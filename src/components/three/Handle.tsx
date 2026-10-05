/**
 * Puxadores: barra, perfil de alumínio, cava e botão.
 *
 * A posição segue a regra que o marceneiro usa na obra: em porta alta o
 * puxador fica a ~1,05 m do chão, do lado oposto à dobradiça; em balcão fica
 * perto do topo; em aéreo, perto da base; em gaveta, no centro da borda de
 * cima. O tamanho (`length`) acompanha a frente, sem passar de 42 cm.
 */
import { getHandleMaterial, getPlainMaterial } from './finishMaterials';
import { computeHandleLayout } from '../../lib/handleLayout';
import type { HandleInput } from '../../lib/handleLayout';
import type { HandleColor } from '../../types';

interface HandleProps extends HandleInput {
  color: HandleColor;
}

/** Puxador na origem da frente; o `z` positivo sai da face da porta. */
export function Handle(props: HandleProps) {
  const { style, color } = props;
  if (style === 'nenhum') return null;

  const layout = computeHandleLayout(props);
  const metal = getHandleMaterial(color);
  const vertical = layout.orientation === 'vertical';
  // Cilindros nascem em pé (eixo Y); na horizontal giram 90° em torno de Z.
  const axisRotation: [number, number, number] = vertical ? [0, 0, 0] : [0, 0, Math.PI / 2];

  if (style === 'barra') {
    const postOffset = Math.max(layout.length / 2 - 0.02, 0.01);
    const postCenter = 0.014;
    return (
      <group position={[layout.x, layout.y, 0]}>
        <mesh castShadow rotation={axisRotation} position={[0, 0, 0.032]} material={metal}>
          <cylinderGeometry args={[0.0062, 0.0062, layout.length, 16]} />
        </mesh>
        {[-1, 1].map((sign) => (
          <mesh
            key={sign}
            castShadow
            rotation={[Math.PI / 2, 0, 0]}
            position={vertical ? [0, sign * postOffset, postCenter] : [sign * postOffset, 0, postCenter]}
            material={metal}
          >
            <cylinderGeometry args={[0.0036, 0.0036, 0.028, 10]} />
          </mesh>
        ))}
      </group>
    );
  }

  if (style === 'perfil') {
    const size: [number, number, number] = vertical
      ? [0.014, layout.length, 0.016]
      : [layout.length, 0.014, 0.016];
    return (
      <mesh castShadow position={[layout.x, layout.y, 0.008]} material={metal}>
        <boxGeometry args={size} />
      </mesh>
    );
  }

  if (style === 'cava') {
    const size: [number, number, number] = vertical
      ? [0.013, layout.length, 0.003]
      : [layout.length, 0.013, 0.003];
    return (
      <mesh position={[layout.x, layout.y, 0.0012]} material={getPlainMaterial('#101012', 0.9)}>
        <boxGeometry args={size} />
      </mesh>
    );
  }

  // botão
  return (
    <group position={[layout.x, layout.y, 0]}>
      <mesh castShadow rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.011]} material={metal}>
        <cylinderGeometry args={[0.0165, 0.0165, 0.022, 24]} />
      </mesh>
      <mesh castShadow rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.022]} material={metal}>
        <sphereGeometry args={[0.0165, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  );
}
