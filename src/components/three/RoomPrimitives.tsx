import { RoundedBox } from '@react-three/drei';
import { getPlainMaterial } from './finishMaterials';

export type Vec3 = [number, number, number];

interface BoxProps {
  size: Vec3;
  /** Centro em x/z; `y` é a altura da BASE da caixa. */
  position: Vec3;
  color: string;
  radius?: number;
  rough?: number;
  metal?: number;
  rotation?: Vec3;
}

/** Caixa de quinas arredondadas: nada em móvel de verdade tem canto vivo. */
export function Box({ size, position, color, radius = 0.008, rough = 0.75, metal = 0, rotation }: BoxProps) {
  const safeRadius = Math.max(Math.min(radius, Math.min(...size) / 2 - 0.0004), 0.0005);
  return (
    <RoundedBox
      args={size}
      radius={safeRadius}
      smoothness={3}
      position={[position[0], position[1] + size[1] / 2, position[2]]}
      rotation={rotation}
      castShadow
      receiveShadow
      material={getPlainMaterial(color, rough, metal)}
    />
  );
}

export function Cylinder({
  radius,
  height,
  position,
  color,
  radiusBottom,
  rough = 0.7,
  metal = 0,
  rotation,
  segments = 20,
  emissive,
}: {
  radius: number;
  height: number;
  position: Vec3;
  color: string;
  radiusBottom?: number;
  rough?: number;
  metal?: number;
  rotation?: Vec3;
  segments?: number;
  emissive?: boolean;
}) {
  return (
    <mesh
      position={[position[0], position[1] + height / 2, position[2]]}
      rotation={rotation}
      castShadow
      receiveShadow
      material={emissive ? undefined : getPlainMaterial(color, rough, metal)}
    >
      <cylinderGeometry args={[radius, radiusBottom ?? radius, height, segments]} />
      {/* abajur/luminária: o tecido acende por dentro (o bloom faz o brilho) */}
      {emissive ? <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} roughness={0.8} /> : null}
    </mesh>
  );
}

