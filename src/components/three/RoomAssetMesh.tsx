/**
 * Os objetos do cenário, montados com formas arredondadas e detalhes.
 *
 * Continuam sem arquivo de modelo (leves, offline, editáveis por código), mas
 * agora com almofadas, pés, puxadores, vidros e decoração: o cenário é a base
 * que a IA transforma em foto, e quanto mais legível o cômodo, mais fiel fica
 * o resultado. Cada modelo é centrado na pegada (x/z) e apoiado no piso
 * (y = 0), na escala real em metros. Com rotação 0 a "frente" aponta para +Z.
 */
import type { RoomAssetId } from '../../types';

import { EXTRA_MODELS } from './extraAssets';
import { getPlainMaterial } from './finishMaterials';
import { Box, Cylinder } from './RoomPrimitives';
import type { Vec3 } from './RoomPrimitives';

const FABRIC = '#a39c90';
const FABRIC_DARK = '#8a8378';
const LINEN = '#e6e0d2';
const WOOD = '#b08558';
const WOOD_DARK = '#6d4b31';
const WHITE = '#f3f2ee';
const STEEL = '#c9cdd1';
const BLACK = '#232427';
const TERRACOTTA = '#b8694d';
const SAGE = '#8ea58a';

/** Pilha de livros: o detalhe que faz uma mesa parecer usada. */
function Books({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      <Box size={[0.24, 0.03, 0.17]} position={[0, 0, 0]} color="#2f4858" radius={0.003} rough={0.8} />
      <Box size={[0.22, 0.025, 0.16]} position={[0.005, 0.03, 0]} color="#d9c9a8" radius={0.003} rough={0.8} rotation={[0, 0.12, 0]} />
      <Box size={[0.2, 0.022, 0.15]} position={[-0.004, 0.055, 0]} color="#8a4b3d" radius={0.003} rough={0.8} rotation={[0, -0.08, 0]} />
    </group>
  );
}

function Sofa() {
  return (
    <>
      {[-0.9, 0.9].flatMap((x) =>
        [-0.34, 0.34].map((z) => (
          <Cylinder key={`${x}:${z}`} radius={0.022} radiusBottom={0.016} height={0.13} position={[x, 0, z]} color={WOOD_DARK} />
        )),
      )}
      <Box size={[2, 0.16, 0.9]} position={[0, 0.13, 0]} color={FABRIC_DARK} radius={0.03} />
      {[-0.66, 0, 0.66].map((x) => (
        <Box key={x} size={[0.64, 0.2, 0.66]} position={[x, 0.29, 0.1]} color={FABRIC} radius={0.05} rough={0.95} />
      ))}
      <Box size={[2, 0.42, 0.14]} position={[0, 0.29, -0.38]} color={FABRIC_DARK} radius={0.05} rough={0.95} />
      {[-0.66, 0, 0.66].map((x) => (
        <Box key={x} size={[0.62, 0.4, 0.2]} position={[x, 0.46, -0.25]} color={FABRIC} radius={0.06} rough={0.95} rotation={[-0.18, 0, 0]} />
      ))}
      {[-0.93, 0.93].map((x) => (
        <Box key={x} size={[0.16, 0.36, 0.9]} position={[x, 0.29, 0]} color={FABRIC_DARK} radius={0.06} rough={0.95} />
      ))}
      <Box size={[0.42, 0.42, 0.13]} position={[-0.7, 0.46, -0.06]} color={TERRACOTTA} radius={0.05} rough={0.95} rotation={[-0.25, 0.4, 0.1]} />
      <Box size={[0.4, 0.4, 0.13]} position={[0.72, 0.46, -0.08]} color={SAGE} radius={0.05} rough={0.95} rotation={[-0.25, -0.35, -0.08]} />
    </>
  );
}

function Armchair() {
  return (
    <>
      {[-0.34, 0.34].flatMap((x) =>
        [-0.34, 0.34].map((z) => (
          <Cylinder key={`${x}:${z}`} radius={0.02} radiusBottom={0.014} height={0.14} position={[x, 0, z]} color={WOOD_DARK} />
        )),
      )}
      <Box size={[0.85, 0.16, 0.85]} position={[0, 0.14, 0]} color={FABRIC_DARK} radius={0.03} />
      <Box size={[0.6, 0.18, 0.62]} position={[0, 0.3, 0.06]} color={FABRIC} radius={0.05} rough={0.95} />
      <Box size={[0.85, 0.46, 0.16]} position={[0, 0.3, -0.34]} color={FABRIC_DARK} radius={0.06} rough={0.95} rotation={[-0.12, 0, 0]} />
      {[-0.36, 0.36].map((x) => (
        <Box key={x} size={[0.14, 0.3, 0.85]} position={[x, 0.3, 0]} color={FABRIC_DARK} radius={0.06} rough={0.95} />
      ))}
    </>
  );
}

function CoffeeTable() {
  return (
    <>
      <Box size={[1, 0.04, 0.55]} position={[0, 0.34, 0]} color={WOOD} radius={0.012} rough={0.55} />
      <Box size={[0.86, 0.02, 0.42]} position={[0, 0.12, 0]} color={WOOD_DARK} radius={0.008} rough={0.6} />
      {[-0.44, 0.44].flatMap((x) =>
        [-0.22, 0.22].map((z) => (
          <Cylinder key={`${x}:${z}`} radius={0.022} radiusBottom={0.014} height={0.34} position={[x, 0, z]} color={WOOD_DARK} />
        )),
      )}
      <Books position={[-0.22, 0.38, 0.02]} />
      <Cylinder radius={0.05} radiusBottom={0.035} height={0.1} position={[0.26, 0.38, -0.05]} color={LINEN} rough={0.35} />
    </>
  );
}

function TvRack() {
  return (
    <>
      {[-0.82, 0.82].flatMap((x) =>
        [-0.16, 0.16].map((z) => (
          <Cylinder key={`${x}:${z}`} radius={0.02} radiusBottom={0.013} height={0.1} position={[x, 0, z]} color={BLACK} metal={0.3} />
        )),
      )}
      <Box size={[1.8, 0.38, 0.45]} position={[0, 0.1, 0]} color={WOOD} radius={0.012} rough={0.55} />
      {[-0.45, 0.45].map((x) => (
        <Box key={x} size={[0.86, 0.32, 0.012]} position={[x, 0.13, 0.226]} color={WOOD_DARK} radius={0.004} rough={0.5} />
      ))}
      <Box size={[0.4, 0.02, 0.2]} position={[0, 0.48, 0]} color={BLACK} radius={0.004} />
      <Box size={[0.12, 0.08, 0.05]} position={[0, 0.5, 0]} color={BLACK} radius={0.004} />
      {/* TV: moldura preta e tela escura de brilho alto */}
      <Box size={[1.12, 0.64, 0.035]} position={[0, 0.53, -0.04]} color="#131417" radius={0.008} rough={0.3} />
      <Box size={[1.1, 0.62, 0.006]} position={[0, 0.54, -0.02]} color="#080a0d" radius={0.004} rough={0.12} metal={0.4} />
    </>
  );
}

function DiningTable() {
  return (
    <>
      <Box size={[1.6, 0.04, 0.9]} position={[0, 0.72, 0]} color={WOOD} radius={0.014} rough={0.5} />
      <Box size={[1.4, 0.06, 0.7]} position={[0, 0.66, 0]} color={WOOD_DARK} radius={0.008} rough={0.6} />
      {[-0.72, 0.72].flatMap((x) =>
        [-0.38, 0.38].map((z) => (
          <Cylinder key={`${x}:${z}`} radius={0.036} radiusBottom={0.024} height={0.72} position={[x, 0, z]} color={WOOD_DARK} rough={0.6} />
        )),
      )}
      <Cylinder radius={0.13} radiusBottom={0.09} height={0.07} position={[0, 0.76, 0]} color={LINEN} rough={0.35} />
      <Cylinder radius={0.05} radiusBottom={0.05} height={0.05} position={[0, 0.83, 0]} color="#c98a3a" rough={0.6} />
    </>
  );
}

function Chair() {
  return (
    <>
      <Box size={[0.45, 0.05, 0.45]} position={[0, 0.42, 0]} color={WOOD} radius={0.02} rough={0.55} />
      {[-0.19, 0.19].flatMap((x) =>
        [-0.19, 0.19].map((z) => (
          <Cylinder key={`${x}:${z}`} radius={0.019} radiusBottom={0.013} height={0.42} position={[x, 0, z]} color={WOOD_DARK} rough={0.6} />
        )),
      )}
      {[-0.19, 0.19].map((x) => (
        <Cylinder key={x} radius={0.016} height={0.46} position={[x, 0.44, -0.19]} color={WOOD_DARK} rough={0.6} />
      ))}
      {[0.62, 0.76].map((y) => (
        <Box key={y} size={[0.4, 0.09, 0.02]} position={[0, y - 0.045, -0.19]} color={WOOD} radius={0.008} rough={0.55} />
      ))}
    </>
  );
}

function Fridge() {
  return (
    <>
      <Box size={[0.7, 1.8, 0.7]} position={[0, 0, 0]} color={STEEL} radius={0.03} rough={0.32} metal={0.65} />
      <Box size={[0.66, 0.008, 0.012]} position={[0, 1.18, 0.352]} color={BLACK} radius={0.002} />
      {[1.3, 0.75].map((y) => (
        <Box key={y} size={[0.022, 0.42, 0.03]} position={[-0.27, y, 0.365]} color="#9aa0a6" radius={0.008} rough={0.3} metal={0.9} />
      ))}
    </>
  );
}

function Stove() {
  return (
    <>
      <Box size={[0.6, 0.86, 0.6]} position={[0, 0, 0]} color={WHITE} radius={0.015} rough={0.35} />
      <Box size={[0.6, 0.02, 0.6]} position={[0, 0.86, 0]} color={BLACK} radius={0.004} rough={0.15} metal={0.3} />
      {[
        [-0.15, -0.14],
        [0.15, -0.14],
        [-0.15, 0.14],
        [0.15, 0.14],
      ].map(([x, z]) => (
        <group key={`${x}:${z}`}>
          <Cylinder radius={0.075} height={0.008} position={[x, 0.88, z]} color="#4a4d52" metal={0.6} rough={0.4} />
          <Cylinder radius={0.03} height={0.014} position={[x, 0.888, z]} color="#1c1d20" metal={0.5} />
        </group>
      ))}
      {[-0.2, -0.1, 0, 0.1, 0.2].map((x) => (
        <Cylinder key={x} radius={0.016} height={0.018} position={[x, 0.78, 0.31]} color={STEEL} metal={0.9} rough={0.3} rotation={[Math.PI / 2, 0, 0]} />
      ))}
      <Box size={[0.5, 0.36, 0.014]} position={[0, 0.22, 0.303]} color="#0b0c0e" radius={0.006} rough={0.1} metal={0.4} />
      <Box size={[0.5, 0.022, 0.03]} position={[0, 0.62, 0.325]} color={STEEL} radius={0.008} rough={0.3} metal={0.9} />
    </>
  );
}

function Counter() {
  return (
    <>
      <Box size={[1.76, 0.08, 0.5]} position={[0, 0, -0.02]} color="#1f2023" radius={0.004} />
      <Box size={[1.8, 0.74, 0.58]} position={[0, 0.08, 0]} color="#e9e6df" radius={0.01} rough={0.5} />
      {[-0.3, 0.3].map((x) => (
        <Box key={x} size={[0.005, 0.7, 0.012]} position={[x, 0.1, 0.293]} color="#b9b5ac" radius={0.001} />
      ))}
      {[-0.55, -0.05, 0.55].map((x) => (
        <Box key={x} size={[0.14, 0.016, 0.024]} position={[x, 0.7, 0.3]} color={STEEL} radius={0.006} rough={0.3} metal={0.9} />
      ))}
      <Box size={[1.8, 0.035, 0.62]} position={[0, 0.82, 0]} color="#59595d" radius={0.004} rough={0.35} />
      {/* pia e torneira */}
      <Box size={[0.52, 0.012, 0.4]} position={[-0.4, 0.855, 0.02]} color={STEEL} radius={0.01} rough={0.3} metal={0.9} />
      <Box size={[0.44, 0.014, 0.32]} position={[-0.4, 0.858, 0.02]} color="#8f959b" radius={0.01} rough={0.35} metal={0.9} />
      <Cylinder radius={0.011} height={0.3} position={[-0.4, 0.855, -0.24]} color={STEEL} metal={0.95} rough={0.25} />
      <Cylinder radius={0.011} height={0.16} position={[-0.4, 1.13, -0.16]} color={STEEL} metal={0.95} rough={0.25} rotation={[Math.PI / 2, 0, 0]} />
    </>
  );
}

function Bed() {
  return (
    <>
      <Box size={[1.66, 0.26, 2.02]} position={[0, 0.06, 0]} color={WOOD_DARK} radius={0.02} rough={0.55} />
      <Box size={[1.76, 1.02, 0.09]} position={[0, 0.04, -1.03]} color="#b9ad9b" radius={0.035} rough={0.95} />
      <Box size={[1.54, 0.24, 1.94]} position={[0, 0.32, 0.02]} color={WHITE} radius={0.07} rough={0.95} />
      <Box size={[1.58, 0.07, 1.3]} position={[0, 0.54, 0.28]} color={LINEN} radius={0.04} rough={0.98} />
      <Box size={[1.6, 0.06, 0.42]} position={[0, 0.58, 0.72]} color={SAGE} radius={0.03} rough={0.98} />
      {[-0.4, 0.4].map((x) => (
        <Box key={x} size={[0.62, 0.15, 0.4]} position={[x, 0.56, -0.7]} color={WHITE} radius={0.07} rough={0.95} rotation={[-0.28, 0, 0]} />
      ))}
      <Box size={[0.38, 0.32, 0.12]} position={[0, 0.6, -0.55]} color={TERRACOTTA} radius={0.05} rough={0.95} rotation={[-0.3, 0.2, 0]} />
    </>
  );
}

function Nightstand() {
  return (
    <>
      <Box size={[0.45, 0.5, 0.4]} position={[0, 0, 0]} color={WOOD} radius={0.01} rough={0.55} />
      <Box size={[0.4, 0.005, 0.01]} position={[0, 0.3, 0.2]} color={WOOD_DARK} radius={0.001} />
      <Cylinder radius={0.014} height={0.02} position={[0, 0.36, 0.205]} color="#c8a24c" metal={0.9} rough={0.3} rotation={[Math.PI / 2, 0, 0]} />
      <Cylinder radius={0.014} height={0.02} position={[0, 0.16, 0.205]} color="#c8a24c" metal={0.9} rough={0.3} rotation={[Math.PI / 2, 0, 0]} />
      {/* abajur */}
      <Cylinder radius={0.045} height={0.02} position={[0.06, 0.5, 0]} color={STEEL} metal={0.8} rough={0.3} />
      <Cylinder radius={0.008} height={0.16} position={[0.06, 0.52, 0]} color={STEEL} metal={0.8} rough={0.3} />
      <Cylinder radius={0.075} radiusBottom={0.11} height={0.13} position={[0.06, 0.66, 0]} color="#f1e2c2" rough={0.9} emissive />
    </>
  );
}

function Desk() {
  return (
    <>
      <Box size={[1.4, 0.035, 0.7]} position={[0, 0.715, 0]} color={WOOD} radius={0.01} rough={0.5} />
      {[-0.65, 0.65].map((x) => (
        <Box key={x} size={[0.04, 0.715, 0.62]} position={[x, 0, 0]} color={WHITE} radius={0.006} rough={0.45} />
      ))}
      <Box size={[1.26, 0.32, 0.02]} position={[0, 0.34, -0.28]} color={WHITE} radius={0.004} rough={0.45} />
      <Box size={[0.4, 0.5, 0.56]} position={[0.42, 0.14, 0]} color={WHITE} radius={0.008} rough={0.45} />
      <Box size={[0.34, 0.006, 0.01]} position={[0.42, 0.42, 0.285]} color={STEEL} radius={0.001} metal={0.9} />
      {/* notebook aberto e caneca */}
      <Box size={[0.34, 0.014, 0.23]} position={[-0.25, 0.75, 0.05]} color="#c4c7cb" radius={0.006} rough={0.3} metal={0.7} />
      <Box size={[0.34, 0.22, 0.008]} position={[-0.25, 0.755, -0.06]} color="#1a1b1e" radius={0.004} rough={0.2} rotation={[-0.32, 0, 0]} />
      <Cylinder radius={0.038} height={0.09} position={[0.05, 0.75, 0.12]} color={TERRACOTTA} rough={0.4} />
    </>
  );
}

function OfficeChair() {
  return (
    <>
      {[0, 1, 2, 3, 4].map((index) => {
        const angle = (index / 5) * Math.PI * 2;
        return (
          <group key={index}>
            <Box
              size={[0.28, 0.025, 0.045]}
              position={[Math.cos(angle) * 0.14, 0.05, Math.sin(angle) * 0.14]}
              rotation={[0, -angle, 0]}
              color={BLACK}
              radius={0.008}
              metal={0.3}
            />
            <mesh position={[Math.cos(angle) * 0.27, 0.03, Math.sin(angle) * 0.27]} castShadow material={getPlainMaterial('#121316', 0.5)}>
              <sphereGeometry args={[0.03, 12, 10]} />
            </mesh>
          </group>
        );
      })}
      <Cylinder radius={0.024} height={0.34} position={[0, 0.07, 0]} color="#3a3d42" metal={0.7} rough={0.35} />
      <Box size={[0.5, 0.08, 0.48]} position={[0, 0.41, 0.01]} color={FABRIC_DARK} radius={0.04} rough={0.95} />
      <Box size={[0.46, 0.5, 0.07]} position={[0, 0.52, -0.23]} color={FABRIC_DARK} radius={0.035} rough={0.95} rotation={[-0.1, 0, 0]} />
      {[-0.27, 0.27].map((x) => (
        <Box key={x} size={[0.04, 0.03, 0.26]} position={[x, 0.6, 0]} color={BLACK} radius={0.012} />
      ))}
    </>
  );
}

function Rug() {
  return (
    <>
      <Box size={[2, 0.014, 1.4]} position={[0, 0, 0]} color="#c9bda6" radius={0.005} rough={1} />
      <Box size={[1.84, 0.016, 1.24]} position={[0, 0, 0]} color="#ddd3bf" radius={0.005} rough={1} />
    </>
  );
}

function Plant() {
  const leaves = Array.from({ length: 16 }, (_, index) => {
    const angle = index * 2.399963; // ângulo áureo: distribui as folhas sem padrão
    const ring = 0.05 + (index % 4) * 0.045;
    return {
      x: Math.cos(angle) * ring,
      z: Math.sin(angle) * ring,
      y: 0.45 + index * 0.05,
      tilt: [Math.sin(angle) * 0.7, angle, -Math.cos(angle) * 0.7] as Vec3,
      color: index % 2 ? '#5f8f52' : '#4c7a45',
    };
  });
  return (
    <>
      <Cylinder radius={0.18} radiusBottom={0.13} height={0.32} position={[0, 0, 0]} color="#b0684d" rough={0.7} />
      <Cylinder radius={0.165} height={0.01} position={[0, 0.315, 0]} color="#3b2f26" rough={1} />
      {[0, 1, 2].map((index) => (
        <Cylinder
          key={index}
          radius={0.012}
          height={0.9}
          position={[Math.cos(index * 2.1) * 0.03, 0.32, Math.sin(index * 2.1) * 0.03]}
          color="#6b5a3a"
          rotation={[Math.sin(index * 2.1) * 0.12, 0, -Math.cos(index * 2.1) * 0.12]}
        />
      ))}
      {leaves.map((leaf, index) => (
        <mesh
          key={index}
          position={[leaf.x, leaf.y, leaf.z]}
          rotation={leaf.tilt}
          scale={[0.55, 1.5, 0.16]}
          castShadow
          material={getPlainMaterial(leaf.color, 0.85)}
        >
          <sphereGeometry args={[0.08, 12, 10]} />
        </mesh>
      ))}
    </>
  );
}

function Window() {
  return (
    <>
      {/* céu e luz do dia atrás do vidro: a janela "brilha" */}
      <mesh position={[0, 0.6, -0.03]}>
        <planeGeometry args={[1.08, 1.08]} />
        <meshBasicMaterial color="#f4f9ff" toneMapped={false} />
      </mesh>
      <Box size={[1.2, 0.06, 0.09]} position={[0, 0, 0]} color="#f2f2f0" radius={0.004} rough={0.5} />
      <Box size={[1.2, 0.06, 0.09]} position={[0, 1.14, 0]} color="#f2f2f0" radius={0.004} rough={0.5} />
      {[-0.57, 0.57].map((x) => (
        <Box key={x} size={[0.06, 1.2, 0.09]} position={[x, 0, 0]} color="#f2f2f0" radius={0.004} rough={0.5} />
      ))}
      <Box size={[0.03, 1.08, 0.06]} position={[0, 0.06, 0]} color="#f2f2f0" radius={0.003} rough={0.5} />
      <Box size={[1.08, 0.03, 0.06]} position={[0, 0.585, 0]} color="#f2f2f0" radius={0.003} rough={0.5} />
      <mesh position={[0, 0.6, 0.005]}>
        <boxGeometry args={[1.08, 1.08, 0.006]} />
        <meshPhysicalMaterial color="#cfe6f5" transparent opacity={0.16} roughness={0.04} metalness={0} />
      </mesh>
      <Box size={[1.34, 0.035, 0.18]} position={[0, -0.03, 0.07]} color="#f7f6f2" radius={0.006} rough={0.5} />
    </>
  );
}

function Door() {
  return (
    <>
      <Box size={[0.96, 0.05, 0.1]} position={[0, 2.1, 0]} color="#f2f0ea" radius={0.004} />
      {[-0.475, 0.475].map((x) => (
        <Box key={x} size={[0.05, 2.14, 0.1]} position={[x, 0, 0]} color="#f2f0ea" radius={0.004} />
      ))}
      <Box size={[0.9, 2.1, 0.04]} position={[0, 0, 0]} color="#e3ded2" radius={0.004} rough={0.55} />
      <Box size={[0.62, 0.8, 0.008]} position={[0, 0.15, 0.022]} color="#d6d0c2" radius={0.003} rough={0.6} />
      <Box size={[0.62, 0.7, 0.008]} position={[0, 1.15, 0.022]} color="#d6d0c2" radius={0.003} rough={0.6} />
      <Cylinder radius={0.016} height={0.06} position={[0.36, 0.99, 0.02]} color={STEEL} metal={0.95} rough={0.25} rotation={[Math.PI / 2, 0, 0]} />
      <Box size={[0.13, 0.022, 0.024]} position={[0.3, 1, 0.075]} color={STEEL} radius={0.008} rough={0.25} metal={0.95} />
    </>
  );
}

function Frame() {
  return (
    <>
      <Box size={[0.8, 0.6, 0.04]} position={[0, 0, 0]} color="#26231f" radius={0.006} rough={0.5} />
      <Box size={[0.72, 0.52, 0.02]} position={[0, 0.04, 0.012]} color="#f6f3ec" radius={0.002} rough={0.9} />
      <Cylinder radius={0.13} height={0.006} position={[-0.1, 0.2, 0.024]} color={TERRACOTTA} rough={0.9} rotation={[Math.PI / 2, 0, 0]} />
      <Box size={[0.3, 0.16, 0.005]} position={[0.14, 0.1, 0.024]} color={SAGE} radius={0.001} rough={0.9} />
      <Box size={[0.4, 0.012, 0.005]} position={[0.02, 0.06, 0.026]} color="#26231f" radius={0.001} rough={0.9} />
    </>
  );
}

function Curtain() {
  const strips = Array.from({ length: 7 }, (_, index) => index);
  return (
    <>
      <Cylinder radius={0.014} height={1.86} position={[0, 2.38, 0.04]} color="#7a6a55" metal={0.5} rough={0.4} rotation={[0, 0, Math.PI / 2]} />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.68, 0, 0.05]}>
          {strips.map((index) => (
            <mesh
              key={index}
              position={[(index - 3) * 0.075, 1.2, Math.sin(index * 1.7) * 0.03]}
              castShadow
              material={getPlainMaterial(LINEN, 0.98)}
            >
              <boxGeometry args={[0.08, 2.34, 0.02]} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}

function FloorLamp() {
  return (
    <>
      <Cylinder radius={0.16} radiusBottom={0.17} height={0.025} position={[0, 0, 0]} color={BLACK} metal={0.4} rough={0.4} />
      <Cylinder radius={0.011} height={1.32} position={[0, 0.02, 0]} color={BLACK} metal={0.5} rough={0.35} />
      <Cylinder radius={0.11} radiusBottom={0.18} height={0.3} position={[0, 1.3, 0]} color="#f1e2c2" rough={0.9} emissive />
    </>
  );
}

const CORE_MODELS: Partial<Record<RoomAssetId, () => React.JSX.Element>> = {
  sofa: Sofa,
  poltrona: Armchair,
  mesa_centro: CoffeeTable,
  rack_tv: TvRack,
  mesa_jantar: DiningTable,
  cadeira: Chair,
  geladeira: Fridge,
  fogao: Stove,
  bancada: Counter,
  cama_casal: Bed,
  criado_mudo: Nightstand,
  mesa_escritorio: Desk,
  cadeira_escritorio: OfficeChair,
  tapete: Rug,
  planta: Plant,
  janela: Window,
  porta: Door,
  quadro: Frame,
  cortina: Curtain,
  luminaria: FloorLamp,
};

export function RoomAssetMesh({ asset }: { asset: RoomAssetId }) {
  const Model = CORE_MODELS[asset] ?? EXTRA_MODELS[asset];
  return Model ? <Model /> : null;
}
