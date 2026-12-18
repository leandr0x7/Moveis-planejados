/**
 * Editor de ambientes: encaixa o móvel na foto real do cliente.
 *
 * Como funciona, em duas etapas:
 *   1. Calibrar a foto — arrastar a linha do horizonte e ajustar a lente e a
 *      altura da câmera até a grade azul acompanhar o piso da foto. Isso
 *      reconstrói a câmera que tirou a foto.
 *   2. Posicionar o móvel — arrastar direto na imagem. O ponteiro é projetado
 *      no plano do piso, então o móvel desliza no chão com a perspectiva
 *      correta em vez de flutuar por cima da foto.
 *
 * Depois disso, o tamanho aparente do móvel deixa de ser opinião: um armário
 * de 2,10m a 3m de distância ocupa na foto exatamente o que ocuparia se
 * estivesse lá.
 */
import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from 'react';
import { computeAssembly3D } from '../lib/assembly3d';
import { FRONT_COVER_ROLES } from '../lib/assembly';
import {
  CALIBRATION_LIMITS,
  apparentWidthFraction,
  floorPointFromPhoto,
  photoPointFromFloor,
} from '../lib/perspective';
import { readPhotoFile } from '../lib/photo';
import { ROOM_PRESETS, ROOM_TYPE_ORDER } from '../lib/rooms';
import { AiRenderPanel } from './AiRenderPanel';
import { RoomEditor } from './RoomEditor';
import { AmbienteCanvas } from './three/AmbienteCanvas';
import type { CaptureOverlay } from './three/AmbienteCanvas';
import type {
  AmbientePhoto,
  AmbienteScene,
  AssemblyResult,
  FurniturePiece,
  FurnitureStyle,
  FurnitureTypeId,
  PieceRole,
  RoomTypeId,
} from '../types';

interface AmbienteEditorProps {
  assembly: AssemblyResult;
  pieces: FurniturePiece[];
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
  scenes: AmbienteScene[];
  activeSceneId: string | null;
  onSelectScene: (id: string) => void;
  onAddScene: (photo: AmbientePhoto) => void;
  onAddRoomScene: (type: RoomTypeId) => void;
  onUpdateScene: (
    id: string,
    patch: Partial<AmbienteScene>,
    label: string,
    coalesceKey?: string,
  ) => void;
  onRemoveScene: (id: string) => void;
  onReorderScene: (id: string, direction: -1 | 1) => void;
  /** Descrição do móvel para a IA de imagem. */
  furnitureDescription: string;
  /** Renderiza o 3D do ambiente (sem a imagem de IA) e devolve o JPEG. */
  onCaptureScene: (scene: AmbienteScene) => Promise<string | null>;
  /** Só é usado pela exportação de slides; o editor em si não precisa. */
  onRegisterCapture?: (capture: CaptureOverlay | null) => void;
}

const NO_HIDDEN_ROLES: PieceRole[] = [];

interface DragState {
  startOffsetXMm: number;
  startDistanceMm: number;
  grabOffsetXMm: number;
  grabDistanceMm: number;
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-xs font-medium text-slate-600">
        {label}
        <span className="font-normal text-slate-400">{format(value)}</span>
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

export function AmbienteEditor({
  assembly,
  pieces,
  style,
  furnitureType,
  scenes,
  activeSceneId,
  onSelectScene,
  onAddScene,
  onAddRoomScene,
  onUpdateScene,
  onRemoveScene,
  onReorderScene,
  furnitureDescription,
  onCaptureScene,
  onRegisterCapture,
}: AmbienteEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pickingRoom, setPickingRoom] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [showFronts, setShowFronts] = useState(true);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [draggingHorizon, setDraggingHorizon] = useState(false);

  const assembly3d = useMemo(() => computeAssembly3D(assembly, pieces), [assembly, pieces]);
  const scene = scenes.find((item) => item.id === activeSceneId) ?? scenes[0] ?? null;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const photo = await readPhotoFile(file);
      onAddScene(photo);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível ler a imagem.');
    }
  }

  function floorPointFromEvent(
    event: ReactPointerEvent<HTMLDivElement>,
  ): { offsetXMm: number; distanceMm: number } | null {
    if (!scene) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return floorPointFromPhoto(
      (event.clientX - rect.left) / rect.width,
      (event.clientY - rect.top) / rect.height,
      scene.camera,
      rect.width / rect.height,
    );
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!scene) return;
    const grabbed = floorPointFromEvent(event);
    if (!grabbed) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      startOffsetXMm: scene.placement.offsetXMm,
      startDistanceMm: scene.placement.distanceMm,
      grabOffsetXMm: grabbed.offsetXMm,
      grabDistanceMm: grabbed.distanceMm,
    });
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag || !scene) return;
    const current = floorPointFromEvent(event);
    if (!current) return;

    // Move pelo deslocamento do ponto agarrado, e não para o ponto absoluto:
    // assim o móvel não salta para debaixo do cursor ao começar o arraste.
    onUpdateScene(
      scene.id,
      {
        placement: {
          ...scene.placement,
          offsetXMm: Math.round(drag.startOffsetXMm + (current.offsetXMm - drag.grabOffsetXMm)),
          distanceMm: Math.round(
            Math.min(
              Math.max(
                drag.startDistanceMm + (current.distanceMm - drag.grabDistanceMm),
                CALIBRATION_LIMITS.DISTANCE_MIN_MM,
              ),
              CALIBRATION_LIMITS.DISTANCE_MAX_MM,
            ),
          ),
        },
      },
      'mover móvel no ambiente',
      `ambiente:${scene.id}:mover`,
    );
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDrag(null);
  }

  function handleHorizonDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!scene) return;
    const box = event.currentTarget.parentElement;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.height === 0) return;
    const fraction = (event.clientY - rect.top) / rect.height;
    onUpdateScene(
      scene.id,
      { camera: { ...scene.camera, horizonFraction: Math.min(Math.max(fraction, -0.4), 1.4) } },
      'ajustar linha do horizonte',
      `ambiente:${scene.id}:horizonte`,
    );
  }

  function updateCamera(patch: Partial<AmbienteScene['camera']>, control: string, label: string) {
    if (!scene) return;
    onUpdateScene(
      scene.id,
      { camera: { ...scene.camera, ...patch } },
      label,
      `ambiente:${scene.id}:${control}`,
    );
  }

  function updatePlacement(
    patch: Partial<AmbienteScene['placement']>,
    control: string,
    label: string,
  ) {
    if (!scene) return;
    onUpdateScene(
      scene.id,
      { placement: { ...scene.placement, ...patch } },
      label,
      `ambiente:${scene.id}:${control}`,
    );
  }

  function updateLighting(
    patch: Partial<AmbienteScene['lighting']>,
    control: string,
    label: string,
  ) {
    if (!scene) return;
    onUpdateScene(
      scene.id,
      { lighting: { ...scene.lighting, ...patch } },
      label,
      `ambiente:${scene.id}:${control}`,
    );
  }

  const floorMarker =
    scene && showGrid
      ? photoPointFromFloor(
          scene.placement.offsetXMm,
          scene.placement.distanceMm,
          scene.camera,
          scene.photo ? scene.photo.width_px / scene.photo.height_px : 1,
        )
      : null;

  const occupiedWidth = scene
    ? apparentWidthFraction(
        assembly.module.width_mm,
        scene.placement.distanceMm,
        scene.camera,
        scene.photo ? scene.photo.width_px / scene.photo.height_px : 1,
      )
    : 0;

  return (
    <div className="flex h-full w-full gap-4 max-md:h-auto max-md:flex-col">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Lista de ambientes */}
      <aside className="flex w-52 shrink-0 flex-col gap-2 overflow-y-auto max-md:w-full max-md:overflow-visible">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="rounded-lg border border-dashed border-slate-300 py-2.5 text-xs font-medium text-slate-600 transition hover:border-slate-500 hover:text-slate-900"
        >
          + Foto do cliente
        </button>
        <button
          type="button"
          onClick={() => setPickingRoom((current) => !current)}
          className="rounded-lg border border-dashed border-slate-300 py-2.5 text-xs font-medium text-slate-600 transition hover:border-slate-500 hover:text-slate-900"
        >
          + Cenário 3D pronto
        </button>
        {pickingRoom ? (
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2">
            {ROOM_TYPE_ORDER.map((type) => (
              <button
                key={type}
                type="button"
                title={ROOM_PRESETS[type].hint}
                onClick={() => {
                  onAddRoomScene(type);
                  setPickingRoom(false);
                }}
                className="rounded-md bg-white px-2 py-2 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-900 hover:text-white"
              >
                {ROOM_PRESETS[type].label}
              </button>
            ))}
          </div>
        ) : null}

        {scenes.map((item, index) => (
          <div
            key={item.id}
            className={`overflow-hidden rounded-lg border transition ${
              item.id === scene?.id ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectScene(item.id)}
              className="block w-full text-left"
            >
              {item.aiImage?.use ? (
                <div className="relative">
                  <img
                    src={item.aiImage.url}
                    alt={item.title}
                    className="h-24 w-full object-cover"
                    draggable={false}
                  />
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-violet-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    IA
                  </span>
                </div>
              ) : item.photo ? (
                <img
                  src={item.photo.url}
                  alt={item.title}
                  className="h-24 w-full object-cover"
                  draggable={false}
                />
              ) : item.room ? (
                <div
                  className="flex h-24 w-full items-end p-2 text-xs font-medium text-slate-700"
                  style={{ background: `linear-gradient(135deg, ${item.room.wallColor}, ${item.room.floorColor})` }}
                >
                  3D · {ROOM_PRESETS[item.room.roomType].label}
                </div>
              ) : (
                <div className="h-24 w-full bg-slate-100" />
              )}
              <span className="block truncate px-2 py-1.5 text-xs font-medium text-slate-700">
                {index + 1}. {item.title}
              </span>
            </button>
            <div className="flex items-center justify-between border-t border-slate-100 px-2 py-1 text-xs">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => onReorderScene(item.id, -1)}
                  disabled={index === 0}
                  className="rounded px-1 text-slate-500 transition hover:bg-slate-100 disabled:text-slate-300"
                  title="Mover para cima"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => onReorderScene(item.id, 1)}
                  disabled={index === scenes.length - 1}
                  className="rounded px-1 text-slate-500 transition hover:bg-slate-100 disabled:text-slate-300"
                  title="Mover para baixo"
                >
                  ↓
                </button>
              </div>
              <button
                type="button"
                onClick={() => onRemoveScene(item.id)}
                className="font-medium text-red-500 transition hover:text-red-700"
              >
                remover
              </button>
            </div>
          </div>
        ))}
      </aside>

      {scene?.room ? (
        <RoomEditor
          scene={scene}
          room={scene.room}
          assembly={assembly}
          pieces={pieces}
          style={style}
          furnitureType={furnitureType}
          onUpdateScene={onUpdateScene}
          furnitureDescription={furnitureDescription}
          onCaptureScene={onCaptureScene}
        />
      ) : (
      <>
      {/* Foto com o móvel */}
      {/* `container-type: size`: a foto se encaixa no espaço (contain) sem JavaScript. */}
      <div
        className="flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 max-md:z-10 max-md:h-[42vh] max-md:flex-none max-md:[@media(min-height:560px)]:sticky max-md:[@media(min-height:560px)]:top-0"
        style={{ containerType: 'size' }}
      >
        {!scene || !scene.photo ? (
          <div className="max-w-md p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              Envie a foto do ambiente do cliente, ou escolha um cenário 3D pronto
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Fotografe a parede onde o móvel vai ficar, de frente e desimpedida.
              Depois é só arrastar a linha do horizonte até a grade acompanhar o
              piso, e arrastar o móvel para o lugar.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
            >
              Escolher foto
            </button>
            {error ? <p className="mt-3 text-xs text-red-600">{error}</p> : null}
          </div>
        ) : (
          <div
            className={`relative ${drag ? 'cursor-grabbing' : 'cursor-grab'}`}
            style={{
              aspectRatio: `${scene.photo.width_px} / ${scene.photo.height_px}`,
              width: `min(100cqw, calc(100cqh * ${scene.photo.width_px / scene.photo.height_px}))`,
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <img
              src={scene.photo.url}
              alt={scene.title}
              className="absolute inset-0 h-full w-full select-none object-cover"
              draggable={false}
            />

            <div className="absolute inset-0">
              <AmbienteCanvas
                scene={scene}
                assembly3d={assembly3d}
                style={style}
                furnitureType={furnitureType}
                showGrid={showGrid}
                hiddenRoles={showFronts ? NO_HIDDEN_ROLES : FRONT_COVER_ROLES}
                onRegisterCapture={onRegisterCapture}
              />
            </div>

            {floorMarker ? (
              <div
                className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-sky-400 bg-sky-400/40"
                style={{
                  left: `${floorMarker.xFraction * 100}%`,
                  top: `${floorMarker.yFraction * 100}%`,
                }}
              />
            ) : null}

            {/* Linha do horizonte, arrastável */}
            <div
              className={`absolute inset-x-0 z-10 -translate-y-1/2 cursor-ns-resize border-t-2 border-dashed ${
                draggingHorizon ? 'border-amber-400' : 'border-amber-300/80'
              }`}
              style={{ top: `${scene.camera.horizonFraction * 100}%`, height: 14 }}
              onPointerDown={(event) => {
                event.stopPropagation();
                event.currentTarget.setPointerCapture(event.pointerId);
                setDraggingHorizon(true);
                handleHorizonDrag(event);
              }}
              onPointerMove={(event) => {
                event.stopPropagation();
                if (draggingHorizon) handleHorizonDrag(event);
              }}
              onPointerUp={(event) => {
                event.stopPropagation();
                setDraggingHorizon(false);
              }}
            >
              <span className="absolute left-2 top-1 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950">
                horizonte
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Controles */}
      {scene ? (
        <aside className="flex w-72 shrink-0 flex-col gap-4 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 max-md:w-full max-md:overflow-visible">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Nome do ambiente
            </label>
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

          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              1. Calibrar a foto
            </h3>
            <p className="text-xs text-slate-500">
              Ajuste até a grade azul acompanhar as linhas do piso da foto.
            </p>
            <RangeField
              label="Linha do horizonte"
              value={scene.camera.horizonFraction}
              min={-0.4}
              max={1.4}
              step={0.005}
              format={(value) => `${Math.round(value * 100)}%`}
              onChange={(value) =>
                updateCamera({ horizonFraction: value }, 'horizonte', 'ajustar linha do horizonte')
              }
            />
            <RangeField
              label="Abertura da lente"
              value={scene.camera.fovDeg}
              min={CALIBRATION_LIMITS.FOV_MIN_DEG}
              max={CALIBRATION_LIMITS.FOV_MAX_DEG}
              step={1}
              format={(value) => `${value}°`}
              onChange={(value) => updateCamera({ fovDeg: value }, 'lente', 'ajustar lente')}
            />
            <RangeField
              label="Altura da câmera"
              value={scene.camera.heightMm}
              min={CALIBRATION_LIMITS.HEIGHT_MIN_MM}
              max={CALIBRATION_LIMITS.HEIGHT_MAX_MM}
              step={10}
              format={(value) => `${(value / 1000).toFixed(2)} m`}
              onChange={(value) =>
                updateCamera({ heightMm: value }, 'altura', 'ajustar altura da câmera')
              }
            />
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={showGrid}
                onChange={(event) => setShowGrid(event.target.checked)}
                className="accent-slate-900"
              />
              Mostrar grade do piso (50cm)
            </label>
          </section>

          <section className="space-y-2.5 border-t border-slate-100 pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              2. Posicionar o móvel
            </h3>
            <p className="text-xs text-slate-500">
              Arraste o móvel direto na foto, ou use os controles.
            </p>
            <RangeField
              label="Distância da câmera"
              value={scene.placement.distanceMm}
              min={CALIBRATION_LIMITS.DISTANCE_MIN_MM}
              max={8000}
              step={10}
              format={(value) => `${(value / 1000).toFixed(2)} m`}
              onChange={(value) =>
                updatePlacement({ distanceMm: value }, 'distancia', 'ajustar distância do móvel')
              }
            />
            <RangeField
              label="Deslocamento lateral"
              value={scene.placement.offsetXMm}
              min={-4000}
              max={4000}
              step={10}
              format={(value) => `${(value / 1000).toFixed(2)} m`}
              onChange={(value) =>
                updatePlacement({ offsetXMm: value }, 'lateral', 'deslocar móvel')
              }
            />
            <RangeField
              label="Giro"
              value={scene.placement.rotationYDeg}
              min={-180}
              max={180}
              step={1}
              format={(value) => `${value}°`}
              onChange={(value) => updatePlacement({ rotationYDeg: value }, 'giro', 'girar móvel')}
            />
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['⟲ 15°', -15, true],
                  ['Frente', 0, false],
                  ['45° ←', -45, false],
                  ['45° →', 45, false],
                  ['Lado ←', -90, false],
                  ['Lado →', 90, false],
                  ['Costas', 180, false],
                  ['15° ⟳', 15, true],
                ] as const
              ).map(([label, angle, relative]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    // Passos de 15° dão a volta completa: 180° + 15° vira -165°.
                    const next = relative ? ((((scene.placement.rotationYDeg + angle + 180) % 360) + 360) % 360) - 180 : angle;
                    updatePlacement({ rotationYDeg: next }, 'giro', 'girar móvel');
                  }}
                  className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-500">
              Nesta distância o móvel ocupa {Math.round(occupiedWidth * 100)}% da largura da foto.
            </p>
          </section>

          <section className="space-y-2.5 border-t border-slate-100 pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              3. Luz e sombra
            </h3>
            <RangeField
              label="Luz principal"
              value={scene.lighting.keyIntensity}
              min={0}
              max={3}
              step={0.05}
              format={(value) => value.toFixed(2)}
              onChange={(value) =>
                updateLighting({ keyIntensity: value }, 'luz', 'ajustar luz principal')
              }
            />
            <RangeField
              label="Luz ambiente"
              value={scene.lighting.ambientIntensity}
              min={0}
              max={3}
              step={0.05}
              format={(value) => value.toFixed(2)}
              onChange={(value) =>
                updateLighting({ ambientIntensity: value }, 'ambiente', 'ajustar luz ambiente')
              }
            />
            <RangeField
              label="Direção da luz"
              value={scene.lighting.keyAzimuthDeg}
              min={-180}
              max={180}
              step={5}
              format={(value) => `${value}°`}
              onChange={(value) =>
                updateLighting({ keyAzimuthDeg: value }, 'direcao', 'ajustar direção da luz')
              }
            />
            <RangeField
              label="Sombra no piso"
              value={scene.lighting.shadowOpacity}
              min={0}
              max={0.9}
              step={0.05}
              format={(value) => `${Math.round(value * 100)}%`}
              onChange={(value) =>
                updateLighting({ shadowOpacity: value }, 'sombra', 'ajustar sombra')
              }
            />
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={showFronts}
                onChange={(event) => setShowFronts(event.target.checked)}
                className="accent-slate-900"
              />
              Mostrar portas e frentes
            </label>
          </section>

          <AiRenderPanel
            scene={scene}
            sceneKind="foto"
            furnitureDescription={furnitureDescription}
            onUpdateScene={onUpdateScene}
            onCaptureBase={onCaptureScene}
          />

          <div className="border-t border-slate-100 pt-3">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Observação para o cliente
            </label>
            <textarea
              value={scene.note}
              rows={3}
              placeholder="Ex: armário na parede da entrada, com puxador preto."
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
      ) : null}
      </>
      )}
    </div>
  );
}

export default AmbienteEditor;
