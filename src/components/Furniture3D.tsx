/**
 * Aba 3D: o móvel em volume, com acabamento, puxadores e portas que abrem.
 *
 * O canvas precisa de altura explícita no container — sem isso o WebGL
 * nasce com 0px e a aba parece "vazia". Por isso o wrapper usa absolute fill.
 *
 * O render é sob demanda (`frameloop="demand"`): só desenha quando algo muda,
 * então a oclusão de ambiente e as sombras não ficam fritando a placa de vídeo
 * com o móvel parado.
 */
import { Component, useEffect, useMemo, useRef, useState } from 'react';
import type { Ref } from 'react';
import type { Group } from 'three';
import type { ErrorInfo, ReactNode } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ContactShadows, Html, Line, OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { FRONT_COVER_ROLES } from '../lib/assembly';
import { MM_TO_M, computeAssembly3D } from '../lib/assembly3d';
import type { Assembly3DResult } from '../lib/assembly3d';
import { furnitureLiftM } from '../lib/finishes';
import { FurnitureModel } from './three/FurnitureModel';
import { KeyLight, PostFx, SOFT_SHADOWS, StudioEnvironment } from './three/StudioLighting';
import type { RenderQuality } from './three/StudioLighting';
import { getPlainMaterial } from './three/finishMaterials';
import type {
  AssemblyResult,
  FurniturePiece,
  FurnitureStyle,
  FurnitureTypeId,
  PieceRole,
} from '../types';

interface Furniture3DProps {
  assembly: AssemblyResult;
  pieces: FurniturePiece[];
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
  selectedPieceId: string | null;
  onSelectPiece: (pieceId: string | null) => void;
  /** Varões dos cabides de um closet em grade. */
  rods?: { x_mm: number; y_mm: number; length_mm: number }[];
}

const NO_HIDDEN_ROLES: PieceRole[] = [];
const QUALITY_KEY = 'moveis:qualidade-3d';
const BACKGROUND = '#e9ebef';

function readQuality(): RenderQuality {
  try {
    return window.localStorage.getItem(QUALITY_KEY) === 'rascunho' ? 'rascunho' : 'alta';
  } catch {
    return 'alta';
  }
}

class CanvasErrorBoundary extends Component<
  { children: ReactNode },
  { message: string | null }
> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: Error) {
    return { message: error.message || 'Falha ao iniciar o WebGL.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Furniture3D WebGL error', error, info);
  }

  render() {
    if (this.state.message) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 p-8 text-center">
          <p className="text-xl font-semibold text-slate-800">Não foi possível abrir o 3D</p>
          <p className="max-w-md text-sm text-slate-600">
            {this.state.message}. Atualize a placa de vídeo / drivers, ou tente outro navegador
            (Chrome ou Edge costumam funcionar melhor).
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Cotas de largura, altura e profundidade, como no projeto executivo. */
function Dimensions({ widthM, heightM, depthM, liftM }: { widthM: number; heightM: number; depthM: number; liftM: number }) {
  const gap = 0.14;
  const top = liftM + heightM;
  const line = (points: [number, number, number][]) => (
    <Line points={points} color="#0f172a" lineWidth={1.2} dashed={false} />
  );
  const label = (text: string, position: [number, number, number]) => (
    <Html position={position} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
      <span className="whitespace-nowrap rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white shadow">
        {text}
      </span>
    </Html>
  );
  const tick = (a: [number, number, number], b: [number, number, number]) => line([a, b]);

  return (
    <group>
      {/* largura, acima do móvel */}
      {line([[-widthM / 2, top + gap, depthM], [widthM / 2, top + gap, depthM]])}
      {tick([-widthM / 2, top + gap - 0.03, depthM], [-widthM / 2, top + gap + 0.03, depthM])}
      {tick([widthM / 2, top + gap - 0.03, depthM], [widthM / 2, top + gap + 0.03, depthM])}
      {label(`${Math.round(widthM / MM_TO_M)} mm`, [0, top + gap + 0.001, depthM])}

      {/* altura, à direita */}
      {line([[widthM / 2 + gap, liftM, depthM], [widthM / 2 + gap, top, depthM]])}
      {tick([widthM / 2 + gap - 0.03, liftM, depthM], [widthM / 2 + gap + 0.03, liftM, depthM])}
      {tick([widthM / 2 + gap - 0.03, top, depthM], [widthM / 2 + gap + 0.03, top, depthM])}
      {label(`${Math.round(heightM / MM_TO_M)} mm`, [widthM / 2 + gap, liftM + heightM / 2, depthM])}

      {/* profundidade, à direita, no piso do móvel */}
      {line([[widthM / 2 + gap, liftM, 0], [widthM / 2 + gap, liftM, depthM]])}
      {tick([widthM / 2 + gap - 0.03, liftM, 0], [widthM / 2 + gap + 0.03, liftM, 0])}
      {label(`${Math.round(depthM / MM_TO_M)} mm`, [widthM / 2 + gap, liftM, depthM / 2])}
    </group>
  );
}

/** Parede e piso do estúdio: o móvel encostado num canto claro e neutro. */
function Backdrop({ widthM, heightM }: { widthM: number; heightM: number }) {
  const wallWidth = Math.max(widthM * 6, 14);
  const wallHeight = Math.max(heightM * 1.8, 3.2);
  return (
    <group>
      <mesh position={[0, wallHeight / 2, -0.012]} receiveShadow material={getPlainMaterial('#d5cfc3', 0.95)}>
        <boxGeometry args={[wallWidth, wallHeight, 0.02]} />
      </mesh>
      <mesh position={[0, 0.045, 0.003]} receiveShadow material={getPlainMaterial('#f5f3ee', 0.7)}>
        <boxGeometry args={[wallWidth, 0.09, 0.012]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.001, 2]} receiveShadow material={getPlainMaterial('#bdb6a9', 0.8)}>
        <planeGeometry args={[wallWidth, 14]} />
      </mesh>
    </group>
  );
}

interface StudioSceneProps {
  assembly3d: Assembly3DResult;
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
  quality: RenderQuality;
  explodeAmountMm?: number;
  hiddenRoles?: PieceRole[];
  selectedPieceId?: string | null;
  onSelectPiece?: (pieceId: string | null) => void;
  open?: boolean;
  showDecor?: boolean;
  showDimensions?: boolean;
  modelRef?: Ref<Group>;
  rods?: { x_mm: number; y_mm: number; length_mm: number }[];
}

/**
 * Tudo que fica DENTRO do canvas do estúdio, menos câmera e controles: luz,
 * parede, piso, sombra, o móvel e os efeitos. Separado para o editor e as
 * ferramentas de exportação usarem exatamente a mesma cena.
 */
export function StudioScene({
  assembly3d,
  style,
  furnitureType,
  quality,
  explodeAmountMm = 0,
  hiddenRoles,
  selectedPieceId = null,
  onSelectPiece,
  open = false,
  showDecor = true,
  showDimensions = false,
  modelRef,
  rods,
}: StudioSceneProps) {
  const { module } = assembly3d;
  const widthM = module.width_mm * MM_TO_M;
  const heightM = module.height_mm * MM_TO_M;
  const depthM = module.depth_mm * MM_TO_M;
  const liftM = furnitureLiftM(style, furnitureType);
  const totalHeightM = heightM + liftM;
  const biggest = Math.max(widthM, totalHeightM, depthM, 0.3);

  return (
    <>
      <StudioEnvironment />
      <KeyLight extent={biggest * 2.2} />
      <Backdrop widthM={widthM} heightM={totalHeightM} />
      <ContactShadows
        position={[0, 0.002, depthM / 2]}
        scale={Math.max(widthM, depthM) * 4}
        opacity={0.4}
        blur={2.6}
        far={Math.max(totalHeightM * 0.5, 0.6)}
        resolution={512}
        color="#1c1914"
      />

      <FurnitureModel
        assembly3d={assembly3d}
        style={style}
        furnitureType={furnitureType}
        explodeAmountMm={explodeAmountMm}
        hiddenRoles={hiddenRoles}
        selectedPieceId={selectedPieceId}
        onSelectPiece={onSelectPiece}
        open={open ? 1 : 0}
        showDecor={showDecor}
        groupRef={modelRef}
        rods={rods}
      />

      {showDimensions ? (
        <Dimensions widthM={widthM} heightM={heightM} depthM={depthM} liftM={liftM} />
      ) : null}

      <PostFx quality={quality} aoRadius={Math.max(biggest * 0.18, 0.3)} />
    </>
  );
}

/** Comando de câmera: vai para um lado do móvel (`azimuth`) ou gira a partir do ângulo atual (`delta`). */
interface CameraCommand {
  id: number;
  azimuth?: number;
  delta?: number;
}

/** Aplica o comando de câmera mantendo a distância e a altura atuais. */
function CameraRig({ command }: { command: CameraCommand | null }) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as OrbitControlsImpl | null;
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!command || !controls) return;
    const target = controls.target;
    const offset = camera.position.clone().sub(target);
    const radius = Math.hypot(offset.x, offset.z);
    const current = Math.atan2(offset.x, offset.z);
    const next = command.azimuth !== undefined ? (command.azimuth * Math.PI) / 180 : current + ((command.delta ?? 0) * Math.PI) / 180;
    camera.position.set(target.x + Math.sin(next) * radius, camera.position.y, target.z + Math.cos(next) * radius);
    controls.update();
    invalidate();
  }, [command, camera, controls, invalidate]);

  return null;
}

const TURN_BUTTONS: { label: string; command: Omit<CameraCommand, 'id'> }[] = [
  { label: '⟲ 30°', command: { delta: -30 } },
  { label: 'Frente', command: { azimuth: 0 } },
  { label: '3/4', command: { azimuth: 35 } },
  { label: 'Lado', command: { azimuth: 90 } },
  { label: 'Costas', command: { azimuth: 180 } },
  { label: '30° ⟳', command: { delta: 30 } },
];

export function Furniture3D({
  assembly,
  pieces,
  style,
  furnitureType,
  selectedPieceId,
  onSelectPiece,
  rods,
}: Furniture3DProps) {
  const [showFronts, setShowFronts] = useState(true);
  const [explodePercent, setExplodePercent] = useState(0);
  const [openDoors, setOpenDoors] = useState(false);
  const [showDecor, setShowDecor] = useState(true);
  const [showDimensions, setShowDimensions] = useState(false);
  // No celular os controles ficam recolhidos para não cobrir o móvel.
  const [showTools, setShowTools] = useState(false);
  const [quality, setQuality] = useState<RenderQuality>(readQuality);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);
  const modelRef = useRef<Group | null>(null);
  const [exporting, setExporting] = useState(false);

  /** Baixa o móvel em 3D (GLB): abre no Blender, SketchUp e em apps de realidade aumentada. */
  async function handleExportGlb() {
    const group = modelRef.current;
    if (!group) return;
    setExporting(true);
    try {
      const { GLTFExporter } = await import('three-stdlib');
      const result = await new Promise<ArrayBuffer>((resolve, reject) => {
        new GLTFExporter().parse(group, (data) => resolve(data as ArrayBuffer), reject, { binary: true, onlyVisible: true });
      });
      const url = URL.createObjectURL(new Blob([result], { type: 'model/gltf-binary' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'movel.glb';
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  const assembly3d = useMemo(() => computeAssembly3D(assembly, pieces), [assembly, pieces]);

  const { module } = assembly3d;
  const widthM = module.width_mm * MM_TO_M;
  const heightM = module.height_mm * MM_TO_M;
  const depthM = module.depth_mm * MM_TO_M;
  const liftM = furnitureLiftM(style, furnitureType);
  const totalHeightM = heightM + liftM;
  const biggest = Math.max(widthM, totalHeightM, depthM, 0.3);

  const cameraKey = `${module.width_mm}x${module.height_mm}x${module.depth_mm}:${liftM}`;
  const target: [number, number, number] = [0, totalHeightM / 2, depthM / 2];
  const cameraPosition: [number, number, number] = [
    biggest * 1.15,
    // Móvel baixo é visto de cima, senão a gaveta aberta parece fechada.
    Math.max(totalHeightM * 0.68, Math.min(totalHeightM * 1.5, 1.6)),
    depthM + biggest * 1.9,
  ];

  const explodeAmountMm = (explodePercent / 100) * Math.max(module.width_mm, module.height_mm) * 0.3;
  const hiddenRoles = showFronts ? NO_HIDDEN_ROLES : FRONT_COVER_ROLES;
  const fx = quality === 'alta';

  function changeQuality(next: RenderQuality) {
    setQuality(next);
    try {
      window.localStorage.setItem(QUALITY_KEY, next);
    } catch {
      // Sem armazenamento: a escolha vale só nesta sessão.
    }
  }

  if (assembly3d.placements.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-xl font-semibold text-slate-800">Sem volume ainda</p>
        <p className="max-w-sm text-sm text-slate-600">
          Gere um tipo de móvel (ou defina o papel das peças) para ver o móvel em 3D.
        </p>
      </div>
    );
  }

  const pill =
    'rounded-lg border border-slate-200 bg-white/90 shadow-sm backdrop-blur-sm';
  const toggle = (active: boolean) =>
    `rounded-md px-2.5 py-1 text-xs font-medium transition ${
      active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
    }`;

  return (
    <div className="relative h-full min-h-[420px] w-full overflow-hidden rounded-xl border border-slate-200" style={{ background: BACKGROUND }}>
      <button
        type="button"
        onClick={() => setShowTools((open) => !open)}
        aria-expanded={showTools}
        className={`absolute bottom-3 left-3 z-20 px-3 py-1.5 text-xs font-semibold text-slate-700 md:hidden ${pill}`}
      >
        {showTools ? '✕ Fechar controles' : '⚙ Controles'}
      </button>

      <div className={`absolute left-3 top-3 z-10 flex flex-col gap-2 ${showTools ? '' : 'max-md:hidden'}`}>
        <div className={`flex gap-1 p-1 ${pill}`}>
          <button type="button" onClick={() => setShowFronts(true)} className={toggle(showFronts)}>
            Por fora
          </button>
          <button type="button" onClick={() => setShowFronts(false)} className={toggle(!showFronts)}>
            Por dentro
          </button>
        </div>

        <div className={`flex flex-col gap-1 p-1 ${pill}`}>
          <button
            type="button"
            onClick={() => setOpenDoors((current) => !current)}
            disabled={!showFronts}
            className={`${toggle(openDoors && showFronts)} disabled:opacity-40`}
          >
            {openDoors ? 'Fechar portas e gavetas' : 'Abrir portas e gavetas'}
          </button>
          <button type="button" onClick={() => setShowDecor((current) => !current)} className={toggle(showDecor)}>
            Decoração {showDecor ? 'ligada' : 'desligada'}
          </button>
          <button type="button" onClick={() => setShowDimensions((current) => !current)} className={toggle(showDimensions)}>
            Cotas
          </button>
        </div>

        <div className={`flex w-52 flex-wrap gap-1 p-1 ${pill}`}>
          {TURN_BUTTONS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setCameraCommand((current) => ({ ...item.command, id: (current?.id ?? 0) + 1 }))}
              className={toggle(false)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <label className={`flex w-52 flex-col gap-1 px-3 py-2 text-xs text-slate-600 ${pill}`}>
          <span className="flex items-center justify-between font-medium">
            Explodir <span className="text-slate-900">{explodePercent}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={explodePercent}
            onChange={(event) => setExplodePercent(Number(event.target.value))}
            className="accent-slate-900"
          />
        </label>
      </div>

      <div className={`absolute right-3 top-3 z-10 flex flex-col items-end gap-2 ${showTools ? 'max-md:top-auto max-md:bottom-3' : 'max-md:hidden'}`}>
        <div className={`pointer-events-none max-w-[14rem] max-md:hidden px-3 py-2 text-xs text-slate-600 ${pill}`}>
          Arraste para girar · botão direito move · scroll aproxima
        </div>
        <button
          type="button"
          onClick={() => void handleExportGlb()}
          disabled={exporting}
          title="Baixa o móvel em 3D (arquivo GLB) para Blender, SketchUp e apps de realidade aumentada"
          className={`${pill} px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-white disabled:opacity-50`}
        >
          {exporting ? 'Gerando…' : 'Baixar 3D (GLB)'}
        </button>
        <div className={`flex gap-1 p-1 ${pill}`} title="Qualidade da imagem 3D">
          <button type="button" onClick={() => changeQuality('alta')} className={toggle(fx)}>
            Qualidade máx.
          </button>
          <button type="button" onClick={() => changeQuality('rascunho')} className={toggle(!fx)}>
            Leve
          </button>
        </div>
      </div>

      <div className="absolute inset-0">
        <CanvasErrorBoundary>
          <Canvas
            key={quality}
            shadows={SOFT_SHADOWS}
            frameloop="demand"
            dpr={[1, 1.75]}
            flat={fx}
            style={{ width: '100%', height: '100%', display: 'block' }}
            gl={{ antialias: !fx, preserveDrawingBuffer: true, alpha: false }}
            onPointerMissed={() => onSelectPiece(null)}
          >
            <color attach="background" args={[BACKGROUND]} />
            <PerspectiveCamera key={cameraKey} makeDefault fov={36} near={0.05} far={200} position={cameraPosition} />
            <OrbitControls
              makeDefault
              target={target}
              enablePan
              enableDamping
              minDistance={0.35}
              maxDistance={biggest * 8}
              maxPolarAngle={Math.PI / 2 - 0.02}
            />

            <CameraRig command={cameraCommand} />
            <StudioScene
              assembly3d={assembly3d}
              style={style}
              furnitureType={furnitureType}
              quality={quality}
              explodeAmountMm={explodeAmountMm}
              hiddenRoles={hiddenRoles}
              selectedPieceId={selectedPieceId}
              onSelectPiece={onSelectPiece}
              open={openDoors && showFronts}
              showDecor={showDecor}
              showDimensions={showDimensions}
              modelRef={modelRef}
              rods={rods}
            />
          </Canvas>
        </CanvasErrorBoundary>
      </div>
    </div>
  );
}

export default Furniture3D;
