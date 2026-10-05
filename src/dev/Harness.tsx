/**
 * Bancada de teste visual do 3D (SÓ em desenvolvimento).
 *
 * Renderiza uma cena em tamanho fixo, independente do tamanho da janela, e
 * envia o quadro para o servidor de desenvolvimento gravar em disco (ver
 * `devShots` em `vite.config.ts`). Permite comparar o 3D de cada modelo sem
 * depender do navegador embutido, que pode estar pequeno.
 *
 *   /__harness?type=guarda_roupa_gavetas&view=iso&open=1&name=teste
 *   /__harness?scene=room&room=sala&open=1&name=sala
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import { computeAssembly } from '../lib/assembly';
import { computeAssembly3D } from '../lib/assembly3d';
import { LOCAL_MATERIALS } from '../lib/catalogData';
import { normalizeStyle } from '../lib/finishes';
import { buildTemplatePieces, getFurnitureType } from '../lib/furnitureTypes';
import { createRoomSetup } from '../lib/rooms';
import { StudioScene } from '../components/Furniture3D';
import { SOFT_SHADOWS } from '../components/three/StudioLighting';
import { furnitureLiftM } from '../lib/finishes';
import { RoomCanvas } from '../components/three/RoomCanvas';
import type { CaptureRoom } from '../components/three/RoomCanvas';
import { ROOM_ASSETS } from '../lib/rooms';
import { RoomAssetMesh } from '../components/three/RoomAssetMesh';
import { StudioEnvironment, KeyLight } from '../components/three/StudioLighting';
import type {
  FurniturePiece,
  FurnitureStyle,
  FurnitureTypeId,
  HandleColor,
  HandleStyle,
  PlinthStyle,
  RoomAssetId,
  RoomTypeId,
} from '../types';

const WIDTH = 1400;
const HEIGHT = 900;

function useParams() {
  return useMemo(() => new URLSearchParams(window.location.search), []);
}

export default function Harness() {
  const params = useParams();
  const [status, setStatus] = useState('renderizando…');
  const captureRef = useRef<CaptureRoom | null>(null);
  const canvasHost = useRef<HTMLDivElement | null>(null);

  const type = (params.get('type') ?? 'armario_2_portas') as FurnitureTypeId;
  const definition = getFurnitureType(type);
  const material = LOCAL_MATERIALS[1];
  const module = {
    width_mm: Number(params.get('w')) || definition.defaultModule.width_mm,
    height_mm: Number(params.get('h')) || definition.defaultModule.height_mm,
    depth_mm: Number(params.get('d')) || definition.defaultModule.depth_mm,
  };

  const style: FurnitureStyle = normalizeStyle(
    {
      ...definition.defaultStyle,
      ...(params.get('structure') ? { structureFinish: params.get('structure') as string } : {}),
      ...(params.get('front') ? { frontFinish: params.get('front') as string } : {}),
      ...(params.get('handle') ? { handle: params.get('handle') as HandleStyle } : {}),
      ...(params.get('handleColor') ? { handleColor: params.get('handleColor') as HandleColor } : {}),
      ...(params.get('plinth') ? { plinth: params.get('plinth') as PlinthStyle } : {}),
      ...(params.get('led') ? { led: params.get('led') === '1' } : {}),
      ...(params.get('decor') ? { decor: params.get('decor') === '1' } : {}),
    },
  );

  const assembly3d = useMemo(() => {
    const pieces: FurniturePiece[] = buildTemplatePieces(type, module, material.thickness_mm).map(
      (piece, index) => ({ ...piece, id: `harness-${index}`, material_id: material.id }),
    );
    const assembly = computeAssembly(pieces, module, [material], {
      thicknessMm: material.thickness_mm,
      layout: definition.layout,
    });
    return computeAssembly3D(assembly, pieces);
    // eslint-disable-next-line
  }, [type, module.width_mm, module.height_mm, module.depth_mm]);

  const open = params.get('open') === '1';
  const view = params.get('view') ?? 'iso';
  const name = params.get('name') ?? 'shot';
  const scene = params.get('scene') ?? 'studio';
  const quality = params.get('fx') === '0' ? 'rascunho' : 'alta';

  const widthM = module.width_mm / 1000;
  const depthM = module.depth_mm / 1000;
  const totalHeight = module.height_mm / 1000 + furnitureLiftM(style, type);
  const biggest = Math.max(widthM, totalHeight, depthM, 0.3);

  const cameraPosition: [number, number, number] =
    view === 'front'
      ? [0, totalHeight * 0.5, depthM + biggest * 2.3]
      : view === 'left'
        ? [-biggest * 1.5, totalHeight * 0.6, depthM + biggest * 1.3]
        : [biggest * 1.1, totalHeight * 0.68, depthM + biggest * 1.55];

  const room = useMemo(() => {
    const roomType = (params.get('room') ?? 'sala') as RoomTypeId;
    const setup = createRoomSetup(roomType, module);
    return { ...setup, open };
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        let dataUrl: string | null = null;
        if (scene === 'room') dataUrl = captureRef.current?.() ?? null;
        else dataUrl = canvasHost.current?.querySelector('canvas')?.toDataURL('image/jpeg', 0.93) ?? null;
        if (!dataUrl) throw new Error('sem captura');
        await fetch(`/__save?name=${encodeURIComponent(name)}`, { method: 'POST', body: dataUrl });
        setStatus(`salvo: ${name}`);
      } catch (error) {
        setStatus(`falhou: ${String(error)}`);
      }
    }, scene === 'asset' ? 2500 : 5500);
    return () => window.clearTimeout(timer);
  }, [name, scene]);

  return (
    <div style={{ background: '#111', minHeight: '100vh', color: '#fff', fontFamily: 'monospace' }}>
      <p style={{ margin: 0, padding: 6, fontSize: 12 }}>{status}</p>
      <div ref={canvasHost} style={{ width: WIDTH, height: HEIGHT }}>
        {scene === 'asset' ? (
          <AssetShot asset={(params.get('asset') ?? 'sofa') as RoomAssetId} />
        ) : scene === 'room' ? (
          <RoomCanvas
            room={room}
            assembly3d={assembly3d}
            style={style}
            furnitureType={type}
            quality={quality}
            onRegisterCapture={(capture) => {
              captureRef.current = capture;
            }}
          />
        ) : (
          <Canvas
            shadows={SOFT_SHADOWS}
            frameloop="always"
            dpr={1}
            flat={quality === 'alta'}
            gl={{ antialias: quality !== 'alta', preserveDrawingBuffer: true, alpha: false }}
          >
            <color attach="background" args={['#e9ebef']} />
            <PerspectiveCamera
              makeDefault
              fov={36}
              near={0.05}
              far={200}
              position={cameraPosition}
              onUpdate={(camera) => camera.lookAt(0, totalHeight / 2, depthM / 2)}
            />
            <StudioScene
              assembly3d={assembly3d}
              style={style}
              furnitureType={type}
              quality={quality}
              open={open}
              showDecor={params.get('decor') !== '0'}
              hiddenRoles={params.get('inside') === '1' ? ['porta', 'gaveta_frente'] : undefined}
            />
          </Canvas>
        )}
      </div>
    </div>
  );
}

/** Miniatura de um objeto do cenário, para a biblioteca de objetos. */
function AssetShot({ asset }: { asset: RoomAssetId }) {
  const def = ROOM_ASSETS[asset];
  const w = def.width_mm / 1000;
  const h = def.height_mm / 1000;
  const d = def.depth_mm / 1000;
  const size = Math.max(w, h, d * 0.9, 0.3);
  return (
    <Canvas shadows={SOFT_SHADOWS} dpr={1} flat gl={{ antialias: false, preserveDrawingBuffer: true, alpha: false }}>
      <color attach="background" args={['#eef0f3']} />
      <PerspectiveCamera
        makeDefault
        fov={30}
        near={0.05}
        far={100}
        position={[size * 1.3, h * 0.55 + size * 0.5, size * 2.2 + d * 0.6]}
        onUpdate={(camera) => camera.lookAt(0, h * 0.48, 0)}
      />
      <StudioEnvironment />
      <KeyLight extent={size * 2} position={[-size, size * 2, size * 1.5]} />
      <RoomAssetMesh asset={asset} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[size * 6, size * 6]} />
        <meshStandardMaterial color="#e2e4e8" roughness={1} />
      </mesh>
    </Canvas>
  );
}
