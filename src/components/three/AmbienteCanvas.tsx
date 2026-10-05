/**
 * O móvel renderizado sobre a foto do ambiente.
 *
 * O canvas é transparente e fica exatamente em cima da foto, com a MESMA
 * proporção — se o enquadramento não fosse idêntico, a projeção mentiria e o
 * móvel apareceria esticado.
 *
 * A câmera não é livre: ela é reconstruída a partir da calibração (lente,
 * altura e linha do horizonte), então quem "move a câmera" é a foto, não o
 * mouse. O que se move é o móvel, no piso.
 */
import { useEffect, useLayoutEffect } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, Grid } from '@react-three/drei';
import { PerspectiveCamera as ThreePerspectiveCamera } from 'three';
import type { Assembly3DResult } from '../../lib/assembly3d';
import { MM_TO_M } from '../../lib/assembly3d';
import {
  cameraPositionM,
  furnitureTransformM,
  keyLightPositionM,
  normalizeCalibration,
  pitchFromHorizon,
} from '../../lib/perspective';
import { FurnitureModel } from './FurnitureModel';
import { StudioEnvironment } from './StudioLighting';
import type {
  AmbienteScene,
  CameraCalibration,
  FurnitureStyle,
  FurnitureTypeId,
  PieceRole,
} from '../../types';

/** Função que devolve o render atual do móvel como PNG com transparência. */
export type CaptureOverlay = () => string;

interface AmbienteCanvasProps {
  scene: AmbienteScene;
  assembly3d: Assembly3DResult;
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
  showGrid?: boolean;
  hiddenRoles?: PieceRole[];
  /** Recebe a função de captura, usada para exportar o slide. */
  onRegisterCapture?: (capture: CaptureOverlay | null) => void;
}

function CalibratedCamera({ calibration }: { calibration: CameraCalibration }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);

  useLayoutEffect(() => {
    const safe = normalizeCalibration(calibration);
    camera.position.set(...cameraPositionM(safe));
    camera.rotation.set(pitchFromHorizon(safe.horizonFraction, safe.fovDeg), 0, 0);

    if (camera instanceof ThreePerspectiveCamera) {
      camera.fov = safe.fovDeg;
      camera.aspect = size.height > 0 ? size.width / size.height : 1;
      camera.near = 0.05;
      camera.far = 400;
    }
    camera.updateProjectionMatrix();
  }, [camera, calibration, size]);

  return null;
}

/**
 * Renderiza sob demanda e devolve o PNG. Rodar o render na hora (em vez de
 * confiar no último quadro) garante que o slide exportado é exatamente o
 * estado atual da cena.
 */
function CaptureBridge({
  onRegisterCapture,
}: {
  onRegisterCapture?: (capture: CaptureOverlay | null) => void;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    if (!onRegisterCapture) return undefined;
    onRegisterCapture(() => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL('image/png');
    });
    return () => onRegisterCapture(null);
  }, [gl, scene, camera, onRegisterCapture]);

  return null;
}

export function AmbienteCanvas({
  scene,
  assembly3d,
  style,
  furnitureType,
  showGrid = false,
  hiddenRoles,
  onRegisterCapture,
}: AmbienteCanvasProps) {
  const { module } = assembly3d;
  const transform = furnitureTransformM(scene.placement);
  const widthM = module.width_mm * MM_TO_M;
  const depthM = module.depth_mm * MM_TO_M;
  const distanceM = scene.placement.distanceMm * MM_TO_M;

  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
      style={{ pointerEvents: 'none' }}
    >
      <CalibratedCamera calibration={scene.camera} />
      <CaptureBridge onRegisterCapture={onRegisterCapture} />

      <StudioEnvironment intensity={0.7} />
      <ambientLight intensity={scene.lighting.ambientIntensity} />
      <directionalLight
        position={keyLightPositionM(
          scene.lighting,
          scene.placement.distanceMm,
          module.height_mm,
        )}
        intensity={scene.lighting.keyIntensity}
      />

      {/*
        Sombra de contato no piso, embaixo do móvel: é o que faz o móvel
        "pousar" na foto em vez de parecer colado por cima dela.
      */}
      <ContactShadows
        position={[
          scene.placement.offsetXMm * MM_TO_M,
          0.004,
          -distanceM + depthM / 2,
        ]}
        scale={Math.max(widthM, depthM) * 3.2}
        opacity={scene.lighting.shadowOpacity}
        blur={2.6}
        far={Math.max(module.height_mm * MM_TO_M * 0.35, 0.5)}
        resolution={512}
        color="#111827"
      />

      {showGrid ? (
        <Grid
          position={[0, 0, 0]}
          cellSize={0.5}
          cellThickness={0.7}
          cellColor="#38bdf8"
          sectionSize={1}
          sectionThickness={1.2}
          sectionColor="#0ea5e9"
          fadeDistance={Math.max(distanceM * 3, 12)}
          fadeStrength={1}
          infiniteGrid
        />
      ) : null}

      <group position={transform.position} rotation-y={transform.rotationY}>
        <FurnitureModel
          assembly3d={assembly3d}
          style={style}
          furnitureType={furnitureType}
          hiddenRoles={hiddenRoles}
          castShadow
        />
      </group>
    </Canvas>
  );
}
