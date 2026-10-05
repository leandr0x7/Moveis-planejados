/**
 * Desenha a decoração do interior do móvel (roupas, livros, louças).
 *
 * A escolha de OBJETOS e de POSIÇÕES é de `lib/decor.ts`; aqui só se traduz
 * cada item para malhas do three.js. Tudo é feito de primitivas simples e
 * materiais em cache, para dezenas de objetos não pesarem no 3D.
 */
import { useMemo } from 'react';
import { LatheGeometry, Vector2 } from 'three';
import type { Assembly3DResult } from '../../lib/assembly3d';
import { MM_TO_M } from '../../lib/assembly3d';
import {
  computeCompartments,
  itemsForCompartment,
  makeRandom,
  seedFromText,
} from '../../lib/decor';
import type { DecorItem, DecorKind } from '../../lib/decor';
import { getPlainMaterial } from './finishMaterials';

interface FurnitureDecorProps {
  assembly3d: Assembly3DResult;
  kind: DecorKind;
  /** Texto que fixa a "aleatoriedade": o mesmo móvel gera sempre a mesma decoração. */
  seed: string;
}

const STEEL = '#c9ced3';

function vaseGeometry(radius: number, height: number): LatheGeometry {
  const r = radius * MM_TO_M;
  const h = height * MM_TO_M;
  const profile = [
    new Vector2(0.0001, 0),
    new Vector2(r * 0.72, 0),
    new Vector2(r, h * 0.32),
    new Vector2(r * 0.92, h * 0.66),
    new Vector2(r * 0.42, h * 0.9),
    new Vector2(r * 0.46, h),
    new Vector2(r * 0.36, h),
  ];
  return new LatheGeometry(profile, 24);
}

function Vase({ item, position }: { item: Extract<DecorItem, { type: 'vase' }>; position: [number, number, number] }) {
  const geometry = useMemo(() => vaseGeometry(item.radius, item.height), [item.radius, item.height]);
  return (
    <mesh geometry={geometry} position={position} castShadow material={getPlainMaterial(item.color, 0.35)} />
  );
}

function DecorMesh({
  item,
  module,
}: {
  item: DecorItem;
  module: Assembly3DResult['module'];
}) {
  const width = module.width_mm;
  const height = module.height_mm;
  const depth = module.depth_mm;
  const sceneX = (x: number) => (x - width / 2) * MM_TO_M;
  const sceneY = (y: number) => (height - y) * MM_TO_M;
  const midZ = (depth * MM_TO_M) / 2;

  switch (item.type) {
    case 'rod': {
      const length = (item.x1 - item.x0) * MM_TO_M;
      return (
        <mesh
          position={[sceneX((item.x0 + item.x1) / 2), sceneY(item.y), midZ]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
          material={getPlainMaterial(STEEL, 0.25, 1)}
        >
          <cylinderGeometry args={[0.0075, 0.0075, length, 14]} />
        </mesh>
      );
    }
    case 'garment': {
      // Roupa pendurada: uma folha em pé, perpendicular ao varão.
      const z = Math.min(item.width * MM_TO_M, depth * MM_TO_M - 0.16);
      const h = item.height * MM_TO_M;
      return (
        <group position={[sceneX(item.x), sceneY(item.top) - h / 2, midZ]}>
          <mesh castShadow material={getPlainMaterial(item.color, 0.92)}>
            <boxGeometry args={[item.thickness * MM_TO_M, h, z]} />
          </mesh>
          <mesh
            position={[0, h / 2 + 0.014, 0]}
            material={getPlainMaterial('#d8d3c9', 0.5)}
          >
            <boxGeometry args={[0.004, 0.014, z * 0.94]} />
          </mesh>
        </group>
      );
    }
    case 'folded':
      return (
        <mesh
          position={[sceneX(item.x), sceneY(item.y), midZ]}
          castShadow
          material={getPlainMaterial(item.color, 0.95)}
        >
          <boxGeometry args={[item.width * MM_TO_M, item.height * MM_TO_M, item.depth * MM_TO_M]} />
        </mesh>
      );
    case 'book': {
      const frontZ = depth * MM_TO_M - 0.03 - (item.depth * MM_TO_M) / 2;
      return (
        <mesh
          position={[sceneX(item.x), sceneY(item.y), frontZ]}
          rotation={[0, 0, item.tilt]}
          castShadow
          material={getPlainMaterial(item.color, 0.8)}
        >
          <boxGeometry args={[item.width * MM_TO_M, item.height * MM_TO_M, item.depth * MM_TO_M]} />
        </mesh>
      );
    }
    case 'vase':
      return <Vase item={item} position={[sceneX(item.x), sceneY(item.y), depth * MM_TO_M - 0.12]} />;
    case 'plant': {
      const base: [number, number, number] = [sceneX(item.x), sceneY(item.y), depth * MM_TO_M - 0.12];
      const pot = item.potHeight * MM_TO_M;
      const r = item.potRadius * MM_TO_M;
      return (
        <group position={base}>
          <mesh position={[0, pot / 2, 0]} castShadow material={getPlainMaterial('#b0684d', 0.7)}>
            <cylinderGeometry args={[r, r * 0.72, pot, 20]} />
          </mesh>
          {Array.from({ length: item.leaves }).map((_, index) => {
            const angle = (index / item.leaves) * Math.PI * 2;
            return (
              <mesh
                key={index}
                position={[Math.cos(angle) * 0.03, pot + 0.07 + (index % 3) * 0.03, Math.sin(angle) * 0.03]}
                rotation={[Math.sin(angle) * 0.6, 0, -Math.cos(angle) * 0.6]}
                scale={[0.5, 1.5, 0.22]}
                castShadow
                material={getPlainMaterial(index % 2 ? '#5f8f52' : '#4c7a45', 0.85)}
              >
                <sphereGeometry args={[0.05, 12, 10]} />
              </mesh>
            );
          })}
        </group>
      );
    }
    case 'plates':
      return (
        <group position={[sceneX(item.x), sceneY(item.y), midZ]}>
          {Array.from({ length: item.count }).map((_, index) => (
            <mesh
              key={index}
              position={[0, 0.008 + index * 0.017, 0]}
              castShadow
              material={getPlainMaterial(item.color, 0.3)}
            >
              <cylinderGeometry args={[item.radius * MM_TO_M, item.radius * 0.82 * MM_TO_M, 0.014, 32]} />
            </mesh>
          ))}
        </group>
      );
    case 'mug': {
      const h = item.height * MM_TO_M;
      const r = item.radius * MM_TO_M;
      return (
        <group position={[sceneX(item.x), sceneY(item.y), depth * MM_TO_M - 0.15]}>
          <mesh position={[0, h / 2, 0]} castShadow material={getPlainMaterial(item.color, 0.3)}>
            <cylinderGeometry args={[r, r * 0.88, h, 24]} />
          </mesh>
          <mesh
            position={[r + 0.006, h / 2, 0]}
            rotation={[0, 0, 0]}
            material={getPlainMaterial(item.color, 0.3)}
          >
            <torusGeometry args={[h * 0.24, 0.005, 8, 16]} />
          </mesh>
        </group>
      );
    }
    case 'jar': {
      const h = item.height * MM_TO_M;
      const r = item.radius * MM_TO_M;
      return (
        <group position={[sceneX(item.x), sceneY(item.y), depth * MM_TO_M - 0.16]}>
          <mesh position={[0, h / 2, 0]} castShadow material={getPlainMaterial(item.color, 0.25)}>
            <cylinderGeometry args={[r, r, h, 24]} />
          </mesh>
          <mesh position={[0, h + 0.008, 0]} material={getPlainMaterial('#3a3530', 0.5)}>
            <cylinderGeometry args={[r * 1.02, r * 1.02, 0.018, 24]} />
          </mesh>
        </group>
      );
    }
    case 'basket':
      return (
        <mesh
          position={[sceneX(item.x), sceneY(item.y) + (item.height * MM_TO_M) / 2, depth * MM_TO_M - 0.15]}
          castShadow
          material={getPlainMaterial(item.color, 0.95)}
        >
          <boxGeometry args={[item.width * MM_TO_M, item.height * MM_TO_M, item.depth * MM_TO_M]} />
        </mesh>
      );
    default:
      return null;
  }
}

export function FurnitureDecor({ assembly3d, kind, seed }: FurnitureDecorProps) {
  const items = useMemo(() => {
    if (kind === 'nenhum') return [];
    const random = makeRandom(seedFromText(seed));
    return computeCompartments(assembly3d).flatMap((compartment, index) =>
      itemsForCompartment(kind, compartment, random, index),
    );
  }, [assembly3d, kind, seed]);

  return (
    <group>
      {items.map((item, index) => (
        <DecorMesh key={index} item={item} module={assembly3d.module} />
      ))}
    </group>
  );
}
