/**
 * Escolha de acabamento, puxador, base e detalhes do móvel.
 *
 * Usado na tela de abertura do projeto e no painel "Acabamento" do editor: é o
 * mesmo controle nos dois lugares, para o usuário não reaprender. Só mexe na
 * aparência (`FurnitureStyle`); medidas e peças não mudam.
 */
import { useMemo, useState } from 'react';
import { loadMyFinishes, removeMyFinish, saveMyFinish } from '../../lib/myFinishes';
import type { MyFinish } from '../../lib/myFinishes';
import {
  COLOR_SCHEMES,
  FINISHES,
  HANDLE_COLORS,
  HANDLE_STYLES,
  PLINTH_STYLES,
  STRUCTURE_FINISHES,
  getFinish,
  isHexColor,
} from '../../lib/finishes';
import type { FinishDef } from '../../lib/finishes';
import { finishSwatchUrl } from '../../lib/proceduralTextures';
import type { FurnitureStyle } from '../../types';

interface StylePickerProps {
  style: FurnitureStyle;
  onChange: (patch: Partial<FurnitureStyle>) => void;
  /** Mostra só as opções que fazem sentido sem portas (estante aberta, por exemplo). */
  hasFronts?: boolean;
}

/** Roda de cores: qualquer cor, para quando o catálogo não tem a que o cliente quer. */
function CustomColor({
  value,
  onPick,
  label,
  round = false,
}: {
  value: string;
  onPick: (color: string) => void;
  label: string;
  round?: boolean;
}) {
  const active = isHexColor(value);
  return (
    <label
      title="Escolher outra cor"
      className={`relative block cursor-pointer overflow-hidden border-2 transition ${
        round ? 'h-7 w-7 rounded-full' : 'h-9 w-9 rounded-lg'
      } ${active ? 'border-slate-900 ring-2 ring-slate-300' : 'border-white shadow-sm hover:border-slate-300'}`}
      style={{
        background: active
          ? getFinish(value).color
          : 'conic-gradient(#e5484d, #f5d90a, #30a46c, #0091ff, #8e4ec6, #e5484d)',
      }}
    >
      <input
        type="color"
        value={active ? value : '#c39a6b'}
        onChange={(event) => onPick(event.target.value)}
        aria-label={`${label}: outra cor`}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

function FinishSwatches({
  finishes,
  value,
  onSelect,
  label,
}: {
  finishes: FinishDef[];
  value: string;
  onSelect: (id: string) => void;
  label: string;
}) {
  // As miniaturas são geradas uma vez por acabamento e ficam em cache.
  const swatches = useMemo(
    () => finishes.map((finish) => ({ finish, url: finishSwatchUrl(finish) })),
    [finishes],
  );
  const [mine, setMine] = useState<MyFinish[]>(loadMyFinishes);
  const [newName, setNewName] = useState('');
  const savedName = isHexColor(value) ? mine.find((item) => item.hex.toLowerCase() === value.toLowerCase())?.name : undefined;

  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-slate-600">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {swatches.map(({ finish, url }) => {
          const active = finish.id === value;
          return (
            <button
              key={finish.id}
              type="button"
              onClick={() => onSelect(finish.id)}
              title={finish.name}
              aria-label={`${label}: ${finish.name}`}
              aria-pressed={active}
              className={`h-9 w-9 overflow-hidden rounded-lg border-2 transition ${
                active ? 'border-slate-900 ring-2 ring-slate-300' : 'border-white shadow-sm hover:border-slate-300'
              }`}
              style={{
                backgroundColor: finish.color,
                backgroundImage: url ? `url(${url})` : undefined,
                backgroundSize: 'cover',
              }}
            />
          );
        })}
        {mine.map((item) => (
          <button
            key={item.hex}
            type="button"
            onClick={() => onSelect(item.hex)}
            title={`${item.name} (meu acabamento)`}
            aria-label={`${label}: ${item.name}`}
            aria-pressed={value.toLowerCase() === item.hex.toLowerCase()}
            className={`h-9 w-9 rounded-lg border-2 border-dashed transition ${
              value.toLowerCase() === item.hex.toLowerCase() ? 'border-slate-900 ring-2 ring-slate-300' : 'border-slate-300 hover:border-slate-500'
            }`}
            style={{ backgroundColor: item.hex }}
          />
        ))}
        <CustomColor value={value} onPick={onSelect} label={label} />
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {isHexColor(value)
          ? savedName
            ? `${savedName} (meu acabamento)`
            : `Cor personalizada ${value}`
          : (finishes.find((finish) => finish.id === value)?.name ?? '')}
      </p>
      {isHexColor(value) && !savedName ? (
        <div className="mt-1.5 flex gap-1.5">
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="Nome (ex.: Branco Diamante)"
            maxLength={40}
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              setMine(saveMyFinish({ hex: value, name: newName }));
              setNewName('');
            }}
            className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white"
          >
            Salvar nos meus
          </button>
        </div>
      ) : null}
      {savedName ? (
        <button type="button" onClick={() => setMine(removeMyFinish(value))} className="mt-1 text-xs text-red-500 hover:text-red-700">
          Tirar dos meus acabamentos
        </button>
      ) : null}
    </div>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onSelect,
  label,
}: {
  options: { id: T; label: string }[];
  value: T;
  onSelect: (id: T) => void;
  label: string;
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-slate-600">{label}</p>
      <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onSelect(option.id)}
            aria-pressed={option.id === value}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              option.id === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function StylePicker({ style, onChange, hasFronts = true }: StylePickerProps) {
  const handleHasColor = style.handle === 'barra' || style.handle === 'perfil' || style.handle === 'botao';

  return (
    <div className="space-y-4">
      {hasFronts ? (
        <div>
          <p className="mb-1.5 text-xs font-medium text-slate-600">Esquema de cores pronto</p>
          <div className="flex flex-wrap gap-1.5">
            {COLOR_SCHEMES.map((scheme) => (
              <button
                key={scheme.id}
                type="button"
                onClick={() =>
                  onChange({ structureFinish: scheme.structure, frontFinish: scheme.front, handleColor: scheme.handleColor })
                }
                className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1 pl-1.5 pr-2.5 text-xs font-medium text-slate-700 hover:border-slate-400"
              >
                <span className="flex">
                  <span className="h-4 w-4 rounded-full border border-white" style={{ background: getFinish(scheme.structure).color }} />
                  <span className="-ml-1 h-4 w-4 rounded-full border border-white" style={{ background: getFinish(scheme.front).color }} />
                </span>
                {scheme.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <FinishSwatches
        label="Corpo do móvel"
        finishes={STRUCTURE_FINISHES}
        value={style.structureFinish}
        onSelect={(id) => onChange({ structureFinish: id })}
      />

      {hasFronts ? (
        <>
          <FinishSwatches
            label="Portas e gavetas"
            finishes={FINISHES}
            value={style.frontFinish}
            onSelect={(id) => onChange({ frontFinish: id })}
          />

          <Segmented
            label="Puxador"
            options={HANDLE_STYLES}
            value={style.handle}
            onSelect={(id) => onChange({ handle: id })}
          />

          {handleHasColor ? (
            <div>
              <p className="mb-1.5 text-xs font-medium text-slate-600">Cor do puxador</p>
              <div className="flex gap-2">
                {HANDLE_COLORS.map((color) => (
                  <button
                    key={color.id}
                    type="button"
                    onClick={() => onChange({ handleColor: color.id })}
                    title={color.label}
                    aria-label={`Puxador ${color.label}`}
                    aria-pressed={style.handleColor === color.id}
                    className={`h-7 w-7 rounded-full border-2 transition ${
                      style.handleColor === color.id
                        ? 'border-slate-900 ring-2 ring-slate-300'
                        : 'border-white shadow'
                    }`}
                    style={{ background: color.color }}
                  />
                ))}
                <CustomColor round value={style.handleColor} onPick={(color) => onChange({ handleColor: color })} label="Puxador" />
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      <Segmented
        label="Base"
        options={PLINTH_STYLES}
        value={style.plinth}
        onSelect={(id) => onChange({ plinth: id })}
      />

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={style.led}
            onChange={(event) => onChange({ led: event.target.checked })}
            className="accent-slate-900"
          />
          Iluminação em LED
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={style.decor}
            onChange={(event) => onChange({ decor: event.target.checked })}
            className="accent-slate-900"
          />
          Decoração dentro do móvel (roupas, livros, louças)
        </label>
      </div>
    </div>
  );
}
