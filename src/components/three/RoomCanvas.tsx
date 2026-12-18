/**
 * O cenário 3D: cômodo, objetos e o móvel do projeto.
 *
 * Dois modos:
 *   - interativo (editor): órbita livre com o mouse e arraste de objetos no piso;
 *   - fixo (slide/exportação): câmera no ângulo salvo, sem controles, e captura
 *     do quadro em JPEG para o PDF e o link do cliente.
 *
 * Só o piso e as duas paredes do fundo são desenhados: é a vista "casa de
 * boneca", que deixa ver o móvel de qualquer ângulo sem parede na frente.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { Edges, OrbitControls, PerspectiveCamera } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Assembly3DResult } from '../../lib/assembly3d';
import { MM_TO_M } from '../../lib/assembly3d';
import { floorTileSizeM } from '../../lib/proceduralTextures';
import { ROOM_ASSETS, ROOM_CAMERA_FOV_DEG, ROOM_PRESETS, defaultRoomView } from '../../lib/rooms';
import { furnitureLiftM } from '../../lib/finishes';
import { FurnitureModel } from './FurnitureModel';
import { BoxGeometry } from 'three';
import { getFloorMaterial } from './finishMaterials';
import { RoomAssetMesh } from './RoomAssetMesh';
import { KeyLight, PostFx, SOFT_SHADOWS, StudioEnvironment } from './StudioLighting';
import type { RenderQuality } from './StudioLighting';
import type {
  FurnitureStyle,
  FurnitureTypeId,
  PieceRole,
  RoomCameraView,
  RoomSetup,
} from '../../types';

export const FURNITURE_SELECTION_ID = 'furniture';

/** Devolve o quadro atual como JPEG (dataURL). */
export type CaptureRoom = () => string;
export type GetRoomView = () => RoomCameraView;

interface RoomCanvasProps {
  room: RoomSetup;
  assembly3d: Assembly3DResult;
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
  quality?: RenderQuality;
  interactive?: boolean;
  selectedId?: string | null;
  hiddenRoles?: PieceRole[];
  onSelect?: (id: string | null) => void;
  /** Arraste em andamento: recebe a posição desejada do centro, em mm. */
  onMove?: (id: string, x_mm: number, z_mm: number) => void;
  onRegisterCapture?: (capture: CaptureRoom | null) => void;
  onRegisterViewGetter?: (getter: GetRoomView | null) => void;
  /** Proporção do quadro, para o enquadramento automático. Padrão: 16:9. */
  viewAspect?: number;
  /** Parede, piso e teto continuam além do cômodo: base da imagem de IA, sem vazio em volta. */
  enclosed?: boolean;
}

interface DragState {
  id: string;
  /** Posição do objeto quando foi agarrado, em metros. */
  startX: number;
  startZ: number;
  /** Distância entre o objeto e o ponto do piso agarrado; definida no 1º movimento. */
  offset: { x: number; z: number } | null;
}

function CaptureBridge({
  onRegisterCapture,
}: {
  onRegisterCapture?: (capture: CaptureRoom | null) => void;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const get = useThree((state) => state.get);

  useEffect(() => {
    if (!onRegisterCapture) return undefined;
    // `advance` desenha o quadro na hora, com os efeitos (`gl.render` os pularia).
    // Sem isso a captura podia vir antes do primeiro quadro e sair toda preta.
    onRegisterCapture(() => {
      const { size, advance } = get();
      // O EffectComposer guarda o tamanho numa variável global: com outro canvas na tela,
      // este herdava o tamanho dele e a captura saía cortada.
      gl.setSize(size.width, size.height);
      advance(performance.now());
      advance(performance.now());
      return gl.domElement.toDataURL('image/jpeg', 0.92);
    });
    return () => onRegisterCapture(null);
  }, [gl, scene, camera, get, onRegisterCapture]);

  return null;
}

function ViewBridge({
  controlsRef,
  onRegisterViewGetter,
}: {
  controlsRef: RefObject<OrbitControlsImpl | null>;
  onRegisterViewGetter?: (getter: GetRoomView | null) => void;
}) {
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    if (!onRegisterViewGetter) return undefined;
    onRegisterViewGetter(() => {
      const target = controlsRef.current?.target;
      return {
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: target ? [target.x, target.y, target.z] : [0, 0.8, 0],
      };
    });
    return () => onRegisterViewGetter(null);
  }, [camera, controlsRef, onRegisterViewGetter]);

  return null;
}

/** Piso: caixa fina cujas UVs andam em metros, para a régua ter tamanho real. */
function FloorSlab({ room, extra }: { room: RoomSetup; extra: number }) {
  const kind = room.floorKind ?? ROOM_PRESETS[room.roomType].floorKind;
  const w = room.width_mm * MM_TO_M + 0.2 + extra;
  const d = room.depth_mm * MM_TO_M + 0.1 + extra;
  const tile = floorTileSizeM(kind);

  const geometry = useMemo(() => {
    const box = new BoxGeometry(w, 0.04, d);
    const position = box.getAttribute('position');
    const normal = box.getAttribute('normal');
    const uv = box.getAttribute('uv');
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index) + extra / 2;
      const y = position.getY(index);
      const z = position.getZ(index) + extra / 2;
      if (Math.abs(normal.getY(index)) > 0.5) uv.setXY(index, x / tile, z / tile);
      else if (Math.abs(normal.getZ(index)) > 0.5) uv.setXY(index, x / tile, y / tile);
      else uv.setXY(index, z / tile, y / tile);
    }
    uv.needsUpdate = true;
    return box;
  }, [w, d, tile, extra]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} position={[extra / 2, -0.02, extra / 2]} receiveShadow material={getFloorMaterial(kind, room.floorColor)} />
  );
}

/** Quanto parede, piso e teto passam do cômodo na base da IA, em metros. */
const ENCLOSED_EXTRA_M = 20;

function Shell({ room, enclosed }: { room: RoomSetup; enclosed: boolean }) {
  const w = room.width_mm * MM_TO_M;
  const d = room.depth_mm * MM_TO_M;
  const h = room.height_mm * MM_TO_M;
  const thickness = 0.1;
  // Só para a frente e para a direita: são os lados abertos, por onde a câmera olha.
  const extra = enclosed ? ENCLOSED_EXTRA_M : 0;

  return (
    <group>
      <FloorSlab room={room} extra={extra} />
      {/* Teto visto só por baixo: com a câmera acima dele, não tampa a cena. */}
      {enclosed ? (
        <mesh position={[extra / 2, h, extra / 2]} rotation-x={Math.PI / 2}>
          <planeGeometry args={[w + extra, d + extra]} />
          <meshStandardMaterial color="#ffffff" roughness={0.95} />
        </mesh>
      ) : null}
      {/* parede do fundo */}
      <mesh position={[extra / 2, h / 2, -d / 2 - thickness / 2]} receiveShadow>
        <boxGeometry args={[w + thickness * 2 + extra, h, thickness]} />
        <meshStandardMaterial color={room.wallColor} roughness={0.95} />
      </mesh>
      {/* parede da esquerda */}
      <mesh position={[-w / 2 - thickness / 2, h / 2, extra / 2]} receiveShadow>
        <boxGeometry args={[thickness, h, d + extra]} />
        <meshStandardMaterial color={room.wallColor} roughness={0.95} />
      </mesh>
      {/* rodapé */}
      <mesh position={[extra / 2, 0.05, -d / 2 + 0.01]}>
        <boxGeometry args={[w + extra, 0.1, 0.02]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </mesh>
      <mesh position={[-w / 2 + 0.01, 0.05, extra / 2]}>
        <boxGeometry args={[0.02, 0.1, d + extra]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </mesh>
    </group>
  );
}

/** Contorno azul da pegada do objeto selecionado. */
function SelectionBox({ width, depth, height }: { width: number; depth: number; height: number }) {
  return (
    // `raycast` vazio: o contorno é só desenho e não pode roubar o clique dos vizinhos.
    <mesh position={[0, height / 2, 0]} raycast={() => null}>
      <boxGeometry args={[width + 0.04, height + 0.04, depth + 0.04]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      <Edges color="#2563eb" lineWidth={2} />
    </mesh>
  );
}

function Draggable({
  id,
  x,
  z,
  rotationYDeg,
  interactive,
  onGrab,
  children,
}: {
  id: string;
  x: number;
  z: number;
  rotationYDeg: number;
  interactive: boolean;
  onGrab: (id: string, event: ThreeEvent<PointerEvent>, x: number, z: number) => void;
  children: ReactNode;
}) {
  return (
    <group
      position={[x, 0, z]}
      rotation-y={(rotationYDeg * Math.PI) / 180}
      onPointerDown={interactive ? (event) => onGrab(id, event, x, z) : undefined}
    >
      {children}
    </group>
  );
}

export function RoomCanvas({
  room,
  assembly3d,
  style,
  furnitureType,
  quality = 'alta',
  interactive = false,
  selectedId = null,
  hiddenRoles,
  onSelect,
  onMove,
  onRegisterCapture,
  onRegisterViewGetter,
  viewAspect,
  enclosed = false,
}: RoomCanvasProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const dragRef = useRef<DragState | null>(null);

  // No editor a câmera é do usuário: fixa o enquadramento inicial para que
  // arrastar um objeto (que muda `room`) não devolva a câmera ao ponto de partida.
  const [initialView] = useState<RoomCameraView>(
    () => room.view ?? defaultRoomView(room, viewAspect),
  );
  const view = interactive ? initialView : (room.view ?? defaultRoomView(room, viewAspect));
  const w = room.width_mm * MM_TO_M;
  const d = room.depth_mm * MM_TO_M;
  const h = room.height_mm * MM_TO_M;
  const span = Math.max(w, d);

  const module = assembly3d.module;
  const furnitureWidth = module.width_mm * MM_TO_M;
  const furnitureDepth = module.depth_mm * MM_TO_M;
  const furnitureLift = furnitureLiftM(style, furnitureType);
  const furnitureHeight = module.height_mm * MM_TO_M + furnitureLift;
  const fx = quality === 'alta';

  function handleGrab(id: string, event: ThreeEvent<PointerEvent>, x: number, z: number) {
    event.stopPropagation();
    onSelect?.(id);
    // O ponto tocado está na superfície do objeto, não no piso; a distância
    // até o centro é medida no primeiro movimento, já sobre o plano do piso.
    dragRef.current = { id, startX: x, startZ: z, offset: null };
    if (controlsRef.current) controlsRef.current.enabled = false;
  }

  function handleFloorMove(event: ThreeEvent<PointerEvent>) {
    const drag = dragRef.current;
    if (!drag || !onMove) return;
    if (!drag.offset) {
      drag.offset = { x: event.point.x - drag.startX, z: event.point.z - drag.startZ };
      return;
    }
    onMove(
      drag.id,
      (event.point.x - drag.offset.x) / MM_TO_M,
      (event.point.z - drag.offset.z) / MM_TO_M,
    );
  }

  function endDrag() {
    dragRef.current = null;
    if (controlsRef.current) controlsRef.current.enabled = true;
  }

  // Soltar o botão fora do canvas também encerra o arraste.
  useEffect(() => {
    function release() {
      dragRef.current = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
    }
    window.addEventListener('pointerup', release);
    return () => window.removeEventListener('pointerup', release);
  }, []);

  return (
    <Canvas
      shadows={SOFT_SHADOWS}
      // Editor: só desenha quando algo muda. Exportação: sempre, para garantir
      // que texturas e sombras estejam prontas quando o quadro for capturado.
      frameloop={interactive ? 'demand' : 'always'}
      dpr={interactive ? [1, 1.75] : 1}
      flat={fx}
      gl={{ antialias: !fx, preserveDrawingBuffer: true }}
      onPointerMissed={() => {
        if (interactive) onSelect?.(null);
      }}
    >
      <color attach="background" args={[enclosed ? '#f5f3ef' : '#e3e6ea']} />
      <PerspectiveCamera makeDefault fov={ROOM_CAMERA_FOV_DEG} near={0.05} far={120} position={view.position} />
      {interactive ? (
        <OrbitControls
          ref={controlsRef}
          makeDefault
          target={view.target}
          maxPolarAngle={Math.PI / 2.02}
          minDistance={1}
          maxDistance={span * 3}
        />
      ) : (
        <FixedTarget target={view.target} />
      )}
      <CaptureBridge onRegisterCapture={onRegisterCapture} />
      <ViewBridge controlsRef={controlsRef} onRegisterViewGetter={onRegisterViewGetter} />

      <StudioEnvironment intensity={0.65} />
      <KeyLight extent={span * 0.8} position={[w * 0.3, h * 1.5, d * 0.45]} intensity={1.35} />
      <ambientLight intensity={0.15} />

      <Shell room={room} enclosed={enclosed} />

      {/* Plano invisível do piso: recebe o ponteiro durante o arraste. */}
      {interactive ? (
        <mesh
          rotation-x={-Math.PI / 2}
          position={[0, 0.001, 0]}
          onPointerMove={handleFloorMove}
          onPointerUp={endDrag}
        >
          <planeGeometry args={[span * 4, span * 4]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ) : null}

      {room.items.map((item) => {
        const def = ROOM_ASSETS[item.asset];
        const isSelected = interactive && selectedId === item.id;
        return (
          <Draggable
            key={item.id}
            id={item.id}
            x={item.x_mm * MM_TO_M}
            z={item.z_mm * MM_TO_M}
            rotationYDeg={item.rotationYDeg}
            interactive={interactive}
            onGrab={handleGrab}
          >
            <group position={[0, (def.elevation_mm ?? 0) * MM_TO_M, 0]}>
              <RoomAssetMesh asset={item.asset} />
              {isSelected ? (
                <SelectionBox
                  width={def.width_mm * MM_TO_M}
                  depth={def.depth_mm * MM_TO_M}
                  height={def.height_mm * MM_TO_M}
                />
              ) : null}
            </group>
          </Draggable>
        );
      })}

      <Draggable
        id={FURNITURE_SELECTION_ID}
        x={room.furniture.x_mm * MM_TO_M}
        z={room.furniture.z_mm * MM_TO_M}
        rotationYDeg={room.furniture.rotationYDeg}
        interactive={interactive}
        onGrab={handleGrab}
      >
        {/* O móvel nasce com as costas em z = 0; recentra na pegada. */}
        <group position={[0, 0, -furnitureDepth / 2]}>
          <FurnitureModel
            assembly3d={assembly3d}
            style={style}
            furnitureType={furnitureType}
            hiddenRoles={hiddenRoles}
            open={room.open ? 1 : 0}
            castShadow
          />
        </group>
        {interactive && selectedId === FURNITURE_SELECTION_ID ? (
          <SelectionBox width={furnitureWidth} depth={furnitureDepth} height={furnitureHeight} />
        ) : null}
      </Draggable>

      <PostFx quality={quality} aoRadius={Math.max(span * 0.1, 0.4)} />
    </Canvas>
  );
}

/** Aponta a câmera fixa (sem controles) para o alvo salvo. */
function FixedTarget({ target }: { target: [number, number, number] }) {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    camera.lookAt(target[0], target[1], target[2]);
    camera.updateProjectionMatrix();
  }, [camera, target]);
  return null;
}
