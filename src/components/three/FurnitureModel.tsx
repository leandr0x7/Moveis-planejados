/**
 * O móvel como malhas 3D, sem câmera e sem cena.
 *
 * É deliberadamente um `<group>` solto, e não um `<Canvas>`: a mesma
 * geometria é usada na aba 3D (com órbita), nos cenários e nos slides sobre a
 * foto do cliente. Assim o móvel que o cliente vê na apresentação é exatamente
 * o mesmo que o marceneiro conferiu.
 *
 * A geometria de cada peça continua vindo do motor de montagem (`assembly3d`),
 * então medida e posição nunca divergem do 2D e da lista de corte. O que este
 * arquivo acrescenta é a APARÊNCIA: acabamento com veio, quinas com raio,
 * folga entre portas, puxadores, gavetas com caixa, rodapé/pés, LED e
 * decoração — e portas e gavetas que abrem.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode, Ref } from 'react';
import { Edges } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import type { Group } from 'three';
import type { Assembly3DResult, Placement3D } from '../../lib/assembly3d';
import { explodedCenter, toScenePoint, toSceneSize, MM_TO_M } from '../../lib/assembly3d';
import { decorKindFor } from '../../lib/decor';
import { PLINTH_HEIGHT_MM, furnitureLiftM, getFinish, isWallMounted } from '../../lib/finishes';
import { getFurnitureType } from '../../lib/furnitureTypes';
import { tileSizeM } from '../../lib/proceduralTextures';
import type { FurnitureStyle, FurnitureTypeId, PieceRole } from '../../types';
import { makeBoardGeometry, grainOffsetFor } from './boardGeometry';
import type { GrainDirection } from './boardGeometry';
import { FurnitureDecor } from './FurnitureDecor';
import { getFinishMaterial, getLedMaterial, getPlainMaterial } from './finishMaterials';
import { Handle } from './Handle';
import type { FreeSide } from '../../lib/handleLayout';

export interface FurnitureModelProps {
  assembly3d: Assembly3DResult;
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
  explodeAmountMm?: number;
  hiddenRoles?: PieceRole[];
  selectedPieceId?: string | null;
  onSelectPiece?: (pieceId: string | null) => void;
  castShadow?: boolean;
  /** 0 = fechado, 1 = portas e gavetas abertas. Anima ao mudar. */
  open?: number;
  /** Mostra a decoração do interior (se o estilo também a permitir). */
  showDecor?: boolean;
  /** Grupo raiz do móvel, para exportar o modelo 3D (GLB). */
  groupRef?: Ref<Group>;
  /** Varões de cabide (closet em grade): posição do início, altura e comprimento, em mm. */
  rods?: { x_mm: number; y_mm: number; length_mm: number }[];
}

/** Ângulo máximo de abertura das portas de abrir (~105°). */
const DOOR_OPEN_ANGLE = Math.PI * 0.58;

const FRONT_ROLES: PieceRole[] = ['porta', 'gaveta_frente'];

function grainFor(role: PieceRole): GrainDirection {
  switch (role) {
    case 'tampo':
    case 'base':
    case 'prateleira':
    case 'gaveta_frente':
      return 'horizontal';
    default:
      return 'vertical';
  }
}

function radiusFor(role: PieceRole): number {
  if (FRONT_ROLES.includes(role)) return 0.002;
  return role === 'fundo' ? 0.0005 : 0.0012;
}

// ---------------------------------------------------------------------------
// Animação de abrir e fechar
// ---------------------------------------------------------------------------

/**
 * Valor suavizado em direção a `target`, guardado em ref: portas e gavetas o
 * leem a cada quadro sem re-renderizar o React. Nasce já no destino, então um
 * canvas novo (exportação de slide) já abre com as portas onde deveriam estar.
 */
function useEasedRef(target: number) {
  const value = useRef(target);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    invalidate();
  }, [target, invalidate]);

  useFrame((_, delta) => {
    const difference = target - value.current;
    if (Math.abs(difference) > 0.0008) {
      value.current += difference * Math.min(delta * 7, 1);
      invalidate();
    } else {
      value.current = target;
    }
  });

  return value;
}

// ---------------------------------------------------------------------------
// Peça de MDF
// ---------------------------------------------------------------------------

interface BoardProps {
  size: [number, number, number];
  position?: [number, number, number];
  finishId: string;
  variant?: 'normal' | 'fundo';
  grain: GrainDirection;
  radius: number;
  seed: string;
  castShadow: boolean;
  selected?: boolean;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
  children?: ReactNode;
}

function Board({
  size,
  position,
  finishId,
  variant = 'normal',
  grain,
  radius,
  seed,
  castShadow,
  selected = false,
  onClick,
  children,
}: BoardProps) {
  const [width, height, depth] = size;
  const geometry = useMemo(
    () =>
      makeBoardGeometry(width, height, depth, {
        radius,
        tileM: tileSizeM(getFinish(finishId)),
        grain,
        offset: grainOffsetFor(seed),
      }),
    [width, height, depth, radius, finishId, grain, seed],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh
      geometry={geometry}
      material={getFinishMaterial(finishId, variant)}
      position={position}
      castShadow={castShadow}
      receiveShadow
      onClick={onClick}
    >
      {selected ? <Edges threshold={20} color="#2563eb" lineWidth={2} /> : null}
      {children}
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// Porta
// ---------------------------------------------------------------------------

interface DoorInfo {
  hingeLeft: boolean;
  freeSide: FreeSide;
  /** Para porta de correr: quanto ela desliza quando aberta, em metros. */
  slideDx: number;
}

interface FrontContext {
  style: FurnitureStyle;
  castShadow: boolean;
  selectedPieceId: string | null;
  onSelect?: (event: ThreeEvent<MouseEvent>, pieceId: string) => void;
  openRef: { current: number };
  moduleHeightM: number;
  mount: 'floor' | 'wall';
  liftM: number;
}

function Door({
  placement,
  position,
  size,
  info,
  sliding,
  context,
}: {
  placement: Placement3D;
  position: [number, number, number];
  size: [number, number, number];
  info: DoorInfo;
  sliding: boolean;
  context: FrontContext;
}) {
  const pivot = useRef<Group>(null);
  const [width, height, depth] = size;
  const { style, openRef } = context;
  const direction = info.hingeLeft ? 1 : -1;
  const pivotX = sliding ? position[0] : position[0] - direction * (width / 2);

  const apply = (open: number) => {
    const node = pivot.current;
    if (!node) return;
    if (sliding) node.position.x = position[0] + info.slideDx * open;
    else node.rotation.y = (info.hingeLeft ? -1 : 1) * open * DOOR_OPEN_ANGLE;
  };

  useFrame(() => apply(openRef.current));
  useEffect(() => apply(openRef.current));

  // Dobradiças no eixo da porta: aparecem quando ela abre.
  const hingeY = height > 1.4 ? [height / 2 - 0.12, 0, -height / 2 + 0.12] : [height / 2 - 0.09, -height / 2 + 0.09];

  return (
    <group ref={pivot} position={[pivotX, position[1], position[2]]}>
      {!sliding
        ? hingeY.map((y) => (
            <mesh key={y} position={[0, y, -depth / 2]} castShadow material={getPlainMaterial('#aeb3b8', 0.3, 1)}>
              <cylinderGeometry args={[0.006, 0.006, 0.09, 12]} />
            </mesh>
          ))
        : null}
      <group position={[sliding ? 0 : direction * (width / 2), 0, 0]}>
        <Board
          size={[width, height, depth]}
          finishId={style.frontFinish}
          grain="vertical"
          radius={radiusFor('porta')}
          seed={placement.key}
          castShadow={context.castShadow}
          selected={context.selectedPieceId === placement.pieceId}
          onClick={context.onSelect ? (event) => context.onSelect?.(event, placement.pieceId) : undefined}
        />
        <group position={[0, 0, depth / 2]}>
          <Handle
            kind="porta"
            style={style.handle}
            color={style.handleColor}
            width={width}
            height={height}
            freeSide={info.freeSide}
            centerWorldY={position[1] + context.liftM}
            mount={context.mount}
            tall={context.moduleHeightM >= 1.4}
          />
        </group>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Gaveta: frente + caixa
// ---------------------------------------------------------------------------

function Drawer({
  placement,
  position,
  size,
  moduleDepthM,
  context,
}: {
  placement: Placement3D;
  position: [number, number, number];
  size: [number, number, number];
  moduleDepthM: number;
  context: FrontContext;
}) {
  const node = useRef<Group>(null);
  const [width, height, depth] = size;
  const { style, openRef } = context;

  // A caixa da gaveta vai da traseira da frente até perto do fundo do móvel.
  const bodyDepth = Math.max(moduleDepthM - 0.09, 0.15);
  const bodyWidth = Math.max(width - 0.026, 0.05);
  const bodyHeight = Math.max(height - 0.032, 0.04);
  const wall = 0.015;
  const travel = Math.min(bodyDepth * 0.68, 0.42);
  const bodyZ = -depth / 2 - bodyDepth / 2;

  const apply = (open: number) => {
    if (node.current) node.current.position.z = position[2] + travel * open;
  };
  useFrame(() => apply(openRef.current));
  useEffect(() => apply(openRef.current));

  const finish = style.structureFinish;
  const common = { castShadow: context.castShadow, radius: 0.0006 } as const;

  return (
    <group ref={node} position={position}>
      <Board
        size={[width, height, depth]}
        finishId={style.frontFinish}
        grain="horizontal"
        radius={radiusFor('gaveta_frente')}
        seed={placement.key}
        castShadow={context.castShadow}
        selected={context.selectedPieceId === placement.pieceId}
        onClick={context.onSelect ? (event) => context.onSelect?.(event, placement.pieceId) : undefined}
      />
      <group position={[0, 0, depth / 2]}>
        <Handle
          kind="gaveta"
          style={style.handle}
          color={style.handleColor}
          width={width}
          height={height}
          freeSide="center"
          centerWorldY={position[1] + context.liftM}
          mount={context.mount}
          tall={false}
        />
      </group>
      {/* Caixa: lados, fundo e traseira, em MDF cru */}
      {[-1, 1].map((side) => (
        <Board
          key={side}
          size={[wall, bodyHeight, bodyDepth]}
          position={[side * (bodyWidth / 2 - wall / 2), 0, bodyZ]}
          finishId={finish}
          variant="fundo"
          grain="vertical"
          seed={`${placement.key}:${side}`}
          {...common}
        />
      ))}
      <Board
        size={[bodyWidth - wall * 2, 0.012, bodyDepth]}
        position={[0, -bodyHeight / 2 + 0.012, bodyZ]}
        finishId={finish}
        variant="fundo"
        grain="horizontal"
        seed={`${placement.key}:b`}
        {...common}
      />
      <Board
        size={[bodyWidth - wall * 2, bodyHeight - 0.012, wall]}
        position={[0, 0.006, -depth / 2 - bodyDepth + wall / 2]}
        finishId={finish}
        variant="fundo"
        grain="vertical"
        seed={`${placement.key}:t`}
        {...common}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Rodapé e pés
// ---------------------------------------------------------------------------

function Plinth({
  style,
  widthM,
  depthM,
}: {
  style: FurnitureStyle;
  widthM: number;
  depthM: number;
}) {
  const height = PLINTH_HEIGHT_MM * MM_TO_M;
  if (style.plinth === 'recuado') {
    const recess = 0.06;
    return (
      <mesh
        position={[0, -height / 2, (depthM - recess) / 2]}
        castShadow
        receiveShadow
        material={getFinishMaterial(style.structureFinish, 'fundo')}
      >
        <boxGeometry args={[widthM - 0.004, height, depthM - recess]} />
      </mesh>
    );
  }
  const legMaterial = getPlainMaterial('#2b2724', 0.45, 0.35);
  const insetX = Math.min(0.07, widthM / 4);
  const insetZ = Math.min(0.06, depthM / 4);
  return (
    <group>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh
            key={`${sx}:${sz}`}
            position={[sx * (widthM / 2 - insetX), -height / 2, depthM / 2 + sz * (depthM / 2 - insetZ)]}
            castShadow
            material={legMaterial}
          >
            <cylinderGeometry args={[0.022, 0.014, height, 16]} />
          </mesh>
        )),
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
// O móvel
// ---------------------------------------------------------------------------

/** Móvel sem portas nem gavetas: o interior já fica à vista, então a decoração aparece sempre. */
function isOpenFront(type: FurnitureTypeId): boolean {
  const definition = getFurnitureType(type);
  return definition.doors === 0 && definition.drawers === 0;
}

export function FurnitureModel({
  assembly3d,
  style,
  furnitureType,
  explodeAmountMm = 0,
  hiddenRoles,
  selectedPieceId = null,
  onSelectPiece,
  castShadow = true,
  open = 0,
  showDecor = true,
  groupRef,
  rods,
}: FurnitureModelProps) {
  const { module } = assembly3d;
  const widthM = module.width_mm * MM_TO_M;
  const heightM = module.height_mm * MM_TO_M;
  const depthM = module.depth_mm * MM_TO_M;
  const liftM = furnitureLiftM(style, furnitureType);
  const openRef = useEasedRef(open);

  const visible = useMemo(
    () =>
      assembly3d.placements.filter(
        (placement) => !hiddenRoles || !hiddenRoles.includes(placement.role),
      ),
    [assembly3d.placements, hiddenRoles],
  );

  // Dobradiça e lado do puxador de cada porta, decididos pelo conjunto.
  const doorInfo = useMemo(() => {
    const info = new Map<string, DoorInfo>();
    const doors = assembly3d.placements
      .filter((placement) => placement.role === 'porta')
      .sort((a, b) => a.center.x_mm - b.center.x_mm);
    const sliding = assembly3d.layout?.doorMode === 'correr';
    const middle = module.width_mm / 2;

    doors.forEach((door, index) => {
      if (sliding) {
        const track = door.unitIndex % 2;
        // A porta do trilho da frente desliza sobre a vizinha mais próxima.
        let slideDx = 0;
        if (track === 1) {
          const others = doors.filter((other) => other.unitIndex % 2 === 0);
          const nearest = others.sort(
            (a, b) =>
              Math.abs(a.center.x_mm - door.center.x_mm) - Math.abs(b.center.x_mm - door.center.x_mm),
          )[0];
          if (nearest) slideDx = (nearest.center.x_mm - door.center.x_mm) * 0.92 * MM_TO_M;
        }
        info.set(door.key, {
          hingeLeft: true,
          freeSide: index < doors.length / 2 ? 'right' : 'left',
          slideDx,
        });
      } else {
        const hingeLeft = doors.length === 1 || door.center.x_mm <= middle + 1;
        info.set(door.key, { hingeLeft, freeSide: hingeLeft ? 'right' : 'left', slideDx: 0 });
      }
    });
    return info;
  }, [assembly3d.placements, assembly3d.layout, module.width_mm]);

  const context: FrontContext = {
    style,
    castShadow,
    selectedPieceId,
    onSelect: onSelectPiece
      ? (event, pieceId) => {
          event.stopPropagation();
          onSelectPiece(pieceId);
        }
      : undefined,
    openRef,
    moduleHeightM: heightM,
    mount: isWallMounted(furnitureType) ? 'wall' : 'floor',
    liftM,
  };

  const decorKind = decorKindFor(furnitureType);
  const decorVisible =
    showDecor &&
    style.decor &&
    decorKind !== 'nenhum' &&
    explodeAmountMm === 0 &&
    (open > 0 || (hiddenRoles?.includes('porta') ?? false) || furnitureType === 'estante_portas' || furnitureType === 'personalizado' || isOpenFront(furnitureType));

  return (
    <group ref={groupRef} position={[0, liftM, 0]}>
      {style.plinth !== 'nenhum' && !isWallMounted(furnitureType) ? (
        <Plinth style={style} widthM={widthM} depthM={depthM} />
      ) : null}

      {visible.map((placement) => {
        const center = explodedCenter(placement, module, explodeAmountMm);
        const position = toScenePoint(center, module);
        const size = toSceneSize(placement.size);

        if (placement.role === 'porta') {
          const info = doorInfo.get(placement.key) ?? { hingeLeft: true, freeSide: 'right' as FreeSide, slideDx: 0 };
          return (
            <Door
              key={placement.key}
              placement={placement}
              position={position}
              size={size}
              info={info}
              sliding={assembly3d.layout?.doorMode === 'correr'}
              context={context}
            />
          );
        }

        if (placement.role === 'gaveta_frente') {
          return (
            <Drawer
              key={placement.key}
              placement={placement}
              position={position}
              size={size}
              moduleDepthM={depthM}
              context={context}
            />
          );
        }

        const isBack = placement.role === 'fundo';
        const finishId = style.structureFinish;
        const isShelf = placement.role === 'prateleira' || placement.role === 'tampo';
        return (
          <Board
            key={placement.key}
            size={size}
            position={position}
            finishId={finishId}
            variant={isBack ? 'fundo' : 'normal'}
            grain={grainFor(placement.role)}
            radius={radiusFor(placement.role)}
            seed={placement.key}
            castShadow={castShadow}
            selected={placement.pieceId === selectedPieceId}
            onClick={context.onSelect ? (event) => context.onSelect?.(event, placement.pieceId) : undefined}
          >
            {style.led && isShelf && !isBack ? (
              <mesh
                position={[0, -size[1] / 2 - 0.003, size[2] / 2 - 0.02]}
                material={getLedMaterial()}
              >
                <boxGeometry args={[Math.max(size[0] - 0.02, 0.01), 0.005, 0.01]} />
              </mesh>
            ) : null}
          </Board>
        );
      })}

      {/* LED sob o aéreo: a fita que ilumina a bancada */}
      {style.led && isWallMounted(furnitureType) ? (
        <mesh position={[0, -0.006, depthM - 0.03]} material={getLedMaterial()}>
          <boxGeometry args={[Math.max(widthM - 0.05, 0.05), 0.006, 0.012]} />
        </mesh>
      ) : null}

      {rods?.map((rod, index) => (
        <mesh
          key={index}
          position={toScenePoint({ x_mm: rod.x_mm + rod.length_mm / 2, y_mm: rod.y_mm, z_mm: module.depth_mm / 2 }, module)}
          rotation={[0, 0, Math.PI / 2]}
          material={getPlainMaterial('#a9adb2', 0.25, 0.9)}
          castShadow
        >
          <cylinderGeometry args={[0.0125, 0.0125, rod.length_mm * MM_TO_M, 16]} />
        </mesh>
      ))}

      {decorVisible ? (
        <FurnitureDecor assembly3d={assembly3d} kind={decorKind} seed={`${furnitureType}:${module.width_mm}`} />
      ) : null}
    </group>
  );
}
