/**
 * Editor do cenário 3D: escolher o ambiente, arrastar objetos e o móvel,
 * ajustar cômodo e cores, e travar o ângulo do slide.
 *
 * Toda alteração passa por `onUpdateScene`, então entra no desfazer/refazer
 * como qualquer outra. O arraste usa `coalesceKey` para virar UMA ação no
 * histórico em vez de uma por movimento do mouse.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { computeAssembly3D } from '../lib/assembly3d';
import { FRONT_COVER_ROLES } from '../lib/assembly';
import {
  ASSET_CATEGORIES,
  ROOM_ASSETS,
  ROOM_ASSET_ORDER,
  ROOM_LIMITS,
  ROOM_PRESETS,
  ROOM_TYPE_ORDER,
  assetFootprint,
  clampToRoom,
  createRoomItem,
  createRoomSetup,
  footprintMm,
  snapToRoom,
} from '../lib/rooms';
import type { AssetCategoryId } from '../lib/rooms';
import { AiRenderPanel } from './AiRenderPanel';
import { FURNITURE_SELECTION_ID, RoomCanvas } from './three/RoomCanvas';
import type { GetRoomView } from './three/RoomCanvas';
import type {
  AmbienteScene,
  AssemblyResult,
  FurniturePiece,
  FurnitureStyle,
  FurnitureTypeId,
  PieceRole,
  RoomAssetId,
  RoomSetup,
  RoomTypeId,
} from '../types';

const NO_HIDDEN_ROLES: PieceRole[] = [];

const WALL_SWATCHES = ['#ece7dd', '#ffffff', '#d9dfe3', '#e5d9c9', '#c9d5c6', '#3d4650', '#e8c9c1', '#c5d3e0', '#e9dfa8', '#a9b8a0', '#8f6f5a', '#1f2a37'];
const FLOOR_SWATCHES = ['#b99a75', '#a88a68', '#c9c4b8', '#8c6a4a', '#d8d2c6', '#5a5650', '#e3d3b8', '#6b4a32', '#9a9a98', '#2f2f31', '#cdb9a0', '#7d8a8c'];

interface RoomEditorProps {
  scene: AmbienteScene;
  room: RoomSetup;
  assembly: AssemblyResult;
  pieces: FurniturePiece[];
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
  onUpdateScene: (
    id: string,
    patch: Partial<AmbienteScene>,
    label: string,
    coalesceKey?: string,
  ) => void;
  furnitureDescription: string;
  onCaptureScene: (scene: AmbienteScene) => Promise<string | null>;
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-xs font-medium text-slate-600">
        {label}
        <span className="font-normal text-slate-400">{(value / 1000).toFixed(2)} m</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full accent-slate-900"
      />
    </label>
  );
}

function Swatches({
  colors,
  value,
  onChange,
}: {
  colors: string[];
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {colors.map((color) => (
        <button
          key={color}
          type="button"
          onClick={() => onChange(color)}
          aria-label={`Cor ${color}`}
          className={`h-6 w-6 rounded-full border transition ${
            value.toLowerCase() === color ? 'ring-2 ring-slate-900 ring-offset-1' : 'border-slate-300'
          }`}
          style={{ background: color }}
        />
      ))}
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-transparent p-0"
        aria-label="Outra cor"
      />
    </div>
  );
}

export function RoomEditor({
  scene,
  room,
  assembly,
  pieces,
  style,
  furnitureType,
  onUpdateScene,
  furnitureDescription,
  onCaptureScene,
}: RoomEditorProps) {
  const [selectedId, setSelectedId] = useState<string | null>(FURNITURE_SELECTION_ID);
  const [showFronts, setShowFronts] = useState(true);
  const [addCategory, setAddCategory] = useState<AssetCategoryId>(room.roomType);
  const viewGetterRef = useRef<GetRoomView | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  // O enquadramento automático depende da proporção do quadro, então o canvas
  // só nasce depois de medir o espaço que ele vai ocupar.
  const [stageAspect, setStageAspect] = useState<number | null>(null);

  useLayoutEffect(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) setStageAspect(rect.width / rect.height);
  }, []);

  const assembly3d = useMemo(() => computeAssembly3D(assembly, pieces), [assembly, pieces]);
  const module = assembly3d.module;

  const furnitureFootprint = footprintMm(module.width_mm, module.depth_mm, room.furniture.rotationYDeg);
  const selectedItem = room.items.find((item) => item.id === selectedId) ?? null;
  const furnitureSelected = selectedId === FURNITURE_SELECTION_ID;

  function updateRoom(patch: Partial<RoomSetup>, label: string, control: string) {
    onUpdateScene(scene.id, { room: { ...room, ...patch } }, label, `ambiente:${scene.id}:${control}`);
  }

  function handleMove(id: string, x_mm: number, z_mm: number) {
    if (id === FURNITURE_SELECTION_ID) {
      const next = snapToRoom(x_mm, z_mm, furnitureFootprint.halfX, furnitureFootprint.halfZ, room);
      if (next.x_mm === room.furniture.x_mm && next.z_mm === room.furniture.z_mm) return;
      updateRoom({ furniture: { ...room.furniture, ...next } }, 'mover móvel', 'mover-movel');
      return;
    }
    const item = room.items.find((entry) => entry.id === id);
    if (!item) return;
    const { halfX, halfZ } = assetFootprint(item);
    const next = snapToRoom(x_mm, z_mm, halfX, halfZ, room);
    if (next.x_mm === item.x_mm && next.z_mm === item.z_mm) return;
    updateRoom(
      { items: room.items.map((entry) => (entry.id === id ? { ...entry, ...next } : entry)) },
      `mover ${ROOM_ASSETS[item.asset].label.toLowerCase()}`,
      `mover-${id}`,
    );
  }

  function handleChangeType(type: RoomTypeId) {
    if (type === room.roomType) return;
    // O nome acompanha o tipo, a menos que o usuário já o tenha mudado.
    const followsType = scene.title === ROOM_PRESETS[room.roomType].label;
    onUpdateScene(
      scene.id,
      {
        room: createRoomSetup(type, module),
        ...(followsType ? { title: ROOM_PRESETS[type].label } : {}),
      },
      `trocar para ${ROOM_PRESETS[type].label.toLowerCase()}`,
    );
    setSelectedId(FURNITURE_SELECTION_ID);
  }

  function handleResize(patch: Partial<Pick<RoomSetup, 'width_mm' | 'depth_mm' | 'height_mm'>>, control: string) {
    const nextSize = { width_mm: room.width_mm, depth_mm: room.depth_mm, ...patch };
    // Reenquadra tudo que ficaria fora das paredes depois de encolher o cômodo.
    const items = room.items.map((item) => {
      const { halfX, halfZ } = assetFootprint(item);
      return { ...item, ...clampToRoom(item.x_mm, item.z_mm, halfX, halfZ, nextSize) };
    });
    const furniture = {
      ...room.furniture,
      ...clampToRoom(
        room.furniture.x_mm,
        room.furniture.z_mm,
        furnitureFootprint.halfX,
        furnitureFootprint.halfZ,
        nextSize,
      ),
    };
    updateRoom({ ...patch, items, furniture }, 'ajustar medidas do cômodo', control);
  }

  function handleAddItem(asset: RoomAssetId) {
    const item = createRoomItem(asset, room);
    updateRoom({ items: [...room.items, item] }, `adicionar ${ROOM_ASSETS[asset].label.toLowerCase()}`, `add-${item.id}`);
    setSelectedId(item.id);
  }

  function handleRemoveSelected() {
    if (!selectedItem) return;
    updateRoom(
      { items: room.items.filter((item) => item.id !== selectedItem.id) },
      `remover ${ROOM_ASSETS[selectedItem.asset].label.toLowerCase()}`,
      `remover-${selectedItem.id}`,
    );
    setSelectedId(null);
  }

  function handleRotateSelected(step: number) {
    if (furnitureSelected) {
      const rotation = (room.furniture.rotationYDeg + step + 360) % 360;
      const footprint = footprintMm(module.width_mm, module.depth_mm, rotation);
      const next = clampToRoom(room.furniture.x_mm, room.furniture.z_mm, footprint.halfX, footprint.halfZ, room);
      updateRoom({ furniture: { ...next, rotationYDeg: rotation } }, 'girar móvel', 'girar-movel');
      return;
    }
    if (!selectedItem) return;
    const rotation = (selectedItem.rotationYDeg + step + 360) % 360;
    const { halfX, halfZ } = assetFootprint({ asset: selectedItem.asset, rotationYDeg: rotation });
    const next = clampToRoom(selectedItem.x_mm, selectedItem.z_mm, halfX, halfZ, room);
    updateRoom(
      {
        items: room.items.map((item) =>
          item.id === selectedItem.id ? { ...item, ...next, rotationYDeg: rotation } : item,
        ),
      },
      `girar ${ROOM_ASSETS[selectedItem.asset].label.toLowerCase()}`,
      `girar-${selectedItem.id}`,
    );
  }

  function handleSendToBackWall() {
    if (furnitureSelected) {
      updateRoom(
        { furniture: { ...room.furniture, z_mm: -room.depth_mm / 2 + furnitureFootprint.halfZ } },
        'encostar móvel na parede',
        'parede-movel',
      );
      return;
    }
    if (!selectedItem) return;
    const { halfZ } = assetFootprint(selectedItem);
    updateRoom(
      {
        items: room.items.map((item) =>
          item.id === selectedItem.id ? { ...item, z_mm: -room.depth_mm / 2 + halfZ } : item,
        ),
      },
      'encostar na parede',
      `parede-${selectedItem.id}`,
    );
  }

  function handleSaveView() {
    const view = viewGetterRef.current?.();
    if (!view) return;
    updateRoom({ view }, 'fixar ângulo do slide', 'angulo');
  }

  /**
   * A IA parte do ângulo que está NA TELA, e ele fica fixado: senão ela receberia
   * o enquadramento automático e a imagem sairia de um ponto que ninguém escolheu.
   */
  function handleCaptureForAi(target: AmbienteScene) {
    const view = viewGetterRef.current?.() ?? room.view;
    updateRoom({ view }, 'fixar ângulo do slide', 'angulo');
    return onCaptureScene({ ...target, room: { ...room, view } });
  }

  const selectionLabel = furnitureSelected
    ? 'Seu móvel'
    : selectedItem
      ? ROOM_ASSETS[selectedItem.asset].label
      : null;

  return (
    <>
      <div
        ref={stageRef}
        className="relative min-w-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 max-md:z-10 max-md:h-[42vh] max-md:flex-none max-md:[@media(min-height:560px)]:sticky max-md:[@media(min-height:560px)]:top-0"
      >
        {stageAspect === null ? null : (
        <RoomCanvas
          viewAspect={stageAspect}
          key={scene.id + room.roomType}
          room={room}
          assembly3d={assembly3d}
          style={style}
          furnitureType={furnitureType}
          interactive
          selectedId={selectedId}
          hiddenRoles={showFronts ? NO_HIDDEN_ROLES : FRONT_COVER_ROLES}
          onSelect={setSelectedId}
          onMove={handleMove}
          onRegisterViewGetter={(getter) => {
            viewGetterRef.current = getter;
          }}
        />
        )}
        <p className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-white/85 px-2.5 py-1 text-xs text-slate-600 shadow-sm">
          Arraste o móvel ou qualquer objeto no piso<span className="max-md:hidden"> · gire a visão com o botão do mouse</span>
        </p>
      </div>

      <aside className="flex w-72 shrink-0 flex-col gap-4 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 max-md:w-full max-md:overflow-visible">
        {/* Primeiro do painel: fica colado na imagem, para ver o cômodo mudar enquanto arrasta. */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Medidas do cômodo</h3>
          <RangeField
            label="Largura"
            value={room.width_mm}
            min={ROOM_LIMITS.WIDTH_MIN_MM}
            max={ROOM_LIMITS.WIDTH_MAX_MM}
            step={100}
            onChange={(value) => handleResize({ width_mm: value }, 'largura')}
          />
          <RangeField
            label="Profundidade"
            value={room.depth_mm}
            min={ROOM_LIMITS.DEPTH_MIN_MM}
            max={ROOM_LIMITS.DEPTH_MAX_MM}
            step={100}
            onChange={(value) => handleResize({ depth_mm: value }, 'profundidade')}
          />
          <RangeField
            label="Pé-direito"
            value={room.height_mm}
            min={ROOM_LIMITS.HEIGHT_MIN_MM}
            max={ROOM_LIMITS.HEIGHT_MAX_MM}
            step={50}
            onChange={(value) => handleResize({ height_mm: value }, 'altura')}
          />
        </section>

        <div className="border-t border-slate-100 pt-3">
          <label className="mb-1 block text-xs font-medium text-slate-600">Nome do ambiente</label>
          <input
            value={scene.title}
            onChange={(event) =>
              onUpdateScene(
                scene.id,
                { title: event.target.value },
                'renomear ambiente',
                `ambiente:${scene.id}:titulo`,
              )
            }
            className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ambiente</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {ROOM_TYPE_ORDER.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => handleChangeType(type)}
                title={ROOM_PRESETS[type].hint}
                className={`rounded-md border px-2 py-1.5 text-xs font-medium transition ${
                  room.roomType === type
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 text-slate-600 hover:border-slate-400'
                }`}
              >
                {ROOM_PRESETS[type].label}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-2 border-t border-slate-100 pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Seu móvel</h3>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={Boolean(room.open)}
              onChange={(event) => updateRoom({ open: event.target.checked }, 'abrir ou fechar o móvel', 'abrir')}
              className="accent-slate-900"
            />
            Mostrar com portas e gavetas abertas
          </label>
        </section>

        <section className="space-y-2 border-t border-slate-100 pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {selectionLabel ? `Selecionado: ${selectionLabel}` : 'Nada selecionado'}
          </h3>
          {selectionLabel ? (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleRotateSelected(-90)}
                className="rounded-md border border-slate-300 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                ↺ Girar 90°
              </button>
              <button
                type="button"
                onClick={() => handleRotateSelected(90)}
                className="rounded-md border border-slate-300 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                ↻ Girar 90°
              </button>
              <button
                type="button"
                onClick={handleSendToBackWall}
                className="rounded-md border border-slate-300 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Encostar no fundo
              </button>
              {selectedItem ? (
                <button
                  type="button"
                  onClick={handleRemoveSelected}
                  className="rounded-md border border-red-200 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  Remover
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowFronts((current) => !current)}
                  className="rounded-md border border-slate-300 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {showFronts ? 'Ocultar portas' : 'Mostrar portas'}
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Clique em um objeto ou no seu móvel.</p>
          )}
          {!furnitureSelected ? (
            <button
              type="button"
              onClick={() => setSelectedId(FURNITURE_SELECTION_ID)}
              className="w-full rounded-md bg-slate-100 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              Selecionar meu móvel
            </button>
          ) : null}
        </section>

        <section className="space-y-2 border-t border-slate-100 pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Adicionar objeto
          </h3>
          <div className="flex flex-wrap gap-1">
            {ASSET_CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => setAddCategory(category.id)}
                aria-pressed={addCategory === category.id}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  addCategory === category.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {category.label}
              </button>
            ))}
          </div>
          <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
            {ROOM_ASSET_ORDER.filter((asset) => ROOM_ASSETS[asset].category === addCategory).map((asset) => (
              <li key={asset}>
                <button
                  type="button"
                  onClick={() => handleAddItem(asset)}
                  title={`Adicionar ${ROOM_ASSETS[asset].label}`}
                  className="flex w-full items-center gap-2.5 rounded-lg border border-slate-200 bg-white p-1.5 text-left hover:border-slate-400"
                >
                  <img
                    src={`/objetos/${asset}.jpg`}
                    alt=""
                    loading="lazy"
                    width={40}
                    height={40}
                    className="h-10 w-10 shrink-0 rounded-md bg-slate-100 object-cover"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{ROOM_ASSETS[asset].label}</span>
                  <span className="text-lg leading-none text-slate-400">+</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2.5 border-t border-slate-100 pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Parede e piso</h3>
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">Cor da parede</p>
            <Swatches
              colors={WALL_SWATCHES}
              value={room.wallColor}
              onChange={(color) => updateRoom({ wallColor: color }, 'cor da parede', 'parede')}
            />
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">Tipo de piso</p>
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ['madeira', 'Madeira'],
                  ['porcelanato', 'Porcelanato'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateRoom({ floorKind: id }, 'tipo de piso', 'piso-tipo')}
                  aria-pressed={(room.floorKind ?? ROOM_PRESETS[room.roomType].floorKind) === id}
                  className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                    (room.floorKind ?? ROOM_PRESETS[room.roomType].floorKind) === id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">Cor do piso</p>
            <Swatches
              colors={FLOOR_SWATCHES}
              value={room.floorColor}
              onChange={(color) => updateRoom({ floorColor: color }, 'cor do piso', 'piso')}
            />
          </div>
        </section>

        <section className="space-y-2 border-t border-slate-100 pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Ângulo do slide
          </h3>
          <p className="text-xs text-slate-500">
            Gire a visão até ficar bom e fixe. É esse ângulo que vai para o PDF e para o cliente.
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleSaveView}
              className="rounded-md bg-slate-900 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
            >
              Fixar este ângulo
            </button>
            <button
              type="button"
              onClick={() => updateRoom({ view: null }, 'ângulo automático', 'angulo')}
              disabled={room.view === null}
              className="rounded-md border border-slate-300 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Automático
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {room.view ? 'Ângulo fixado.' : 'Usando o enquadramento automático.'}
          </p>
        </section>

        <AiRenderPanel
          scene={scene}
          sceneKind="cena"
          furnitureDescription={furnitureDescription}
          roomType={room.roomType}
          onUpdateScene={onUpdateScene}
          onCaptureBase={handleCaptureForAi}
        />

        <div className="border-t border-slate-100 pt-3">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Observação para o cliente
          </label>
          <textarea
            value={scene.note}
            rows={3}
            placeholder="Ex: armário na parede do fundo, com puxador preto."
            onChange={(event) =>
              onUpdateScene(
                scene.id,
                { note: event.target.value },
                'editar observação do ambiente',
                `ambiente:${scene.id}:nota`,
              )
            }
            className="w-full resize-none rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
      </aside>
    </>
  );
}
