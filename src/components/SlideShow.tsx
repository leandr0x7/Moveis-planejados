/**
 * Modo apresentação: os ambientes em tela cheia, um por vez.
 *
 * Renderiza a cena ao vivo (foto + móvel), e não uma imagem pré-gerada, para
 * que o marceneiro possa mostrar na tela do cliente exatamente o que acabou de
 * ajustar, sem passo de exportação no meio.
 */
import { useEffect, useMemo, useState } from 'react';
import { computeAssembly3D } from '../lib/assembly3d';
import { AmbienteCanvas } from './three/AmbienteCanvas';
import { RoomCanvas } from './three/RoomCanvas';
import type {
  AmbienteScene,
  AssemblyResult,
  FurniturePiece,
  FurnitureStyle,
  FurnitureTypeId,
} from '../types';

interface SlideShowProps {
  scenes: AmbienteScene[];
  assembly: AssemblyResult;
  pieces: FurniturePiece[];
  style: FurnitureStyle;
  furnitureType: FurnitureTypeId;
  projectName: string;
  startIndex?: number;
  onClose: () => void;
}

export function SlideShow({
  scenes,
  assembly,
  pieces,
  style,
  furnitureType,
  projectName,
  startIndex = 0,
  onClose,
}: SlideShowProps) {
  const withPhoto = useMemo(() => scenes.filter((scene) => scene.photo || scene.room), [scenes]);
  const [index, setIndex] = useState(() => Math.min(Math.max(startIndex, 0), Math.max(withPhoto.length - 1, 0)));
  const assembly3d = useMemo(() => computeAssembly3D(assembly, pieces), [assembly, pieces]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight' || event.key === ' ') {
        setIndex((current) => Math.min(current + 1, withPhoto.length - 1));
      }
      if (event.key === 'ArrowLeft') setIndex((current) => Math.max(current - 1, 0));
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, withPhoto.length]);

  const scene = withPhoto[index];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950">
      <header className="flex items-center justify-between px-6 py-3 text-white">
        <div>
          <p className="text-sm font-semibold">{projectName}</p>
          <p className="text-xs text-slate-400">
            {scene ? scene.title : 'Sem ambientes'}
            {withPhoto.length > 0 ? ` · ${index + 1} de ${withPhoto.length}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
        >
          Fechar (Esc)
        </button>
      </header>

      <div className="flex min-h-0 flex-1 items-center justify-center px-6" style={{ containerType: 'size' }}>
        {!scene ? (
          <p className="text-sm text-slate-400">
            Nenhum ambiente para apresentar. Adicione um ambiente primeiro.
          </p>
        ) : scene.aiImage?.use ? (
          <div className="relative max-h-full max-w-full">
            <img
              src={scene.aiImage.url}
              alt={scene.title}
              className="max-h-full max-w-full rounded-sm object-contain shadow-2xl"
              draggable={false}
            />
            <span className="absolute bottom-2 right-2 rounded bg-black/55 px-2 py-1 text-[11px] font-medium text-white">
              Imagem ilustrativa · cor final conforme o material
            </span>
          </div>
        ) : scene.room ? (
          <div
            className="relative shadow-2xl"
            style={{ aspectRatio: '16 / 9', width: 'min(100cqw, calc(100cqh * 16 / 9))' }}
          >
            <RoomCanvas
              key={scene.id}
              room={scene.room}
              assembly3d={assembly3d}
              style={style}
              furnitureType={furnitureType}
            />
          </div>
        ) : !scene.photo ? null : (
          <div
            className="relative shadow-2xl"
            style={{
              aspectRatio: `${scene.photo.width_px} / ${scene.photo.height_px}`,
              width: `min(100cqw, calc(100cqh * ${scene.photo.width_px / scene.photo.height_px}))`,
            }}
          >
            <img
              src={scene.photo.url}
              alt={scene.title}
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
            <div className="absolute inset-0">
              <AmbienteCanvas
                key={scene.id}
                scene={scene}
                assembly3d={assembly3d}
                style={style}
                furnitureType={furnitureType}
              />
            </div>
          </div>
        )}
      </div>

      <footer className="flex items-center justify-between gap-4 px-6 py-4">
        <button
          type="button"
          onClick={() => setIndex((current) => Math.max(current - 1, 0))}
          disabled={index === 0}
          className="rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-30"
        >
          ← Anterior
        </button>

        <p className="min-h-5 flex-1 text-center text-sm text-slate-300">{scene?.note ?? ''}</p>

        <button
          type="button"
          onClick={() => setIndex((current) => Math.min(current + 1, withPhoto.length - 1))}
          disabled={index >= withPhoto.length - 1}
          className="rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-30"
        >
          Próximo →
        </button>
      </footer>
    </div>
  );
}

export default SlideShow;
