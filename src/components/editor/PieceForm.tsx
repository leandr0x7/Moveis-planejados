/**
 * Formulário para acrescentar uma peça ao móvel.
 *
 * Guarda o próprio estado de digitação: o editor só recebe a peça pronta e
 * validada em `onAdd`.
 */
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { COMMON_PIECE_NAMES } from '../../lib/catalogData';
import {
  ROLE_LABELS,
  ROLE_ORDER,
  inferRoleFromName,
  suggestDimensionsForRole,
} from '../../lib/furnitureTypes';
import type { FrontSpec } from '../../lib/furnitureTypes';
import { validateComponentInput } from '../../lib/validation';
import type { ComponentInput, Material, ModuleDimensions, PieceRole } from '../../types';

interface PieceFormProps {
  materials: Material[];
  module: ModuleDimensions;
  /** Organização da frente do modelo: a porta de correr tem medida própria. */
  frontSpec: FrontSpec;
  structuralThickness: number;
  defaultMaterialId: string;
  onAdd: (piece: ComponentInput) => void;
}

interface FormState {
  name: string;
  customName: string;
  role: PieceRole;
  width_mm: string;
  height_mm: string;
  depth_mm: string;
  material_id: string;
  quantity: string;
}

function parseNumber(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (normalized === '') return NaN;
  return Number(normalized);
}

function emptyForm(materialId: string, thickness: number | undefined): FormState {
  return {
    name: COMMON_PIECE_NAMES[0],
    customName: '',
    role: inferRoleFromName(COMMON_PIECE_NAMES[0]),
    width_mm: '',
    height_mm: '',
    depth_mm: thickness ? String(thickness) : '',
    material_id: materialId,
    quantity: '1',
  };
}

const fieldClass = 'w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm';
const labelClass = 'mb-1 block text-xs font-medium text-slate-600';

export function PieceForm({
  materials,
  module,
  frontSpec,
  structuralThickness,
  defaultMaterialId,
  onAdd,
}: PieceFormProps) {
  const [form, setForm] = useState<FormState>(() =>
    emptyForm(defaultMaterialId, materials.find((m) => m.id === defaultMaterialId)?.thickness_mm),
  );
  const [errors, setErrors] = useState<string[]>([]);

  // Sem material escolhido (catálogo carregou depois): usa o primeiro.
  useEffect(() => {
    if (form.material_id === '' && materials.length > 0) {
      setForm((prev) => ({ ...prev, material_id: defaultMaterialId || materials[0].id }));
    }
  }, [materials, defaultMaterialId, form.material_id]);

  // A espessura é propriedade do material: acompanha a escolha.
  const thickness = materials.find((m) => m.id === form.material_id)?.thickness_mm;
  useEffect(() => {
    if (thickness && thickness > 0) {
      setForm((prev) => ({ ...prev, depth_mm: String(thickness) }));
    }
  }, [thickness]);

  function change<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleNameChange(value: string) {
    setForm((prev) => ({
      ...prev,
      name: value,
      role: value === '__custom__' ? prev.role : inferRoleFromName(value),
    }));
  }

  function handleFillFromModule() {
    const suggestion = suggestDimensionsForRole(
      form.role,
      module,
      structuralThickness,
      parseNumber(form.quantity) || 1,
      frontSpec,
    );
    if (!suggestion) {
      setErrors(['Este tipo de peça não tem medida automática. Digite as medidas.']);
      return;
    }
    setErrors([]);
    setForm((prev) => ({
      ...prev,
      width_mm: String(suggestion.width_mm),
      height_mm: String(suggestion.height_mm),
      depth_mm: String(suggestion.depth_mm),
    }));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const candidate: ComponentInput = {
      name: form.name === '__custom__' ? form.customName.trim() : form.name,
      role: form.role,
      width_mm: parseNumber(form.width_mm),
      height_mm: parseNumber(form.height_mm),
      depth_mm: parseNumber(form.depth_mm),
      material_id: form.material_id,
      quantity: parseNumber(form.quantity),
    };

    const result = validateComponentInput(candidate);
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    setErrors([]);
    onAdd(candidate);
    setForm((prev) => ({
      ...emptyForm(prev.material_id, thickness),
      name: prev.name === '__custom__' ? COMMON_PIECE_NAMES[0] : prev.name,
      role: prev.name === '__custom__' ? inferRoleFromName(COMMON_PIECE_NAMES[0]) : prev.role,
    }));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <label className={labelClass}>Nome da peça</label>
        <select
          value={form.name}
          onChange={(event) => handleNameChange(event.target.value)}
          className={fieldClass}
        >
          {COMMON_PIECE_NAMES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value="__custom__">Outro (digitar)…</option>
        </select>
        {form.name === '__custom__' ? (
          <input
            value={form.customName}
            onChange={(event) => change('customName', event.target.value)}
            placeholder="Nome da peça"
            className={`${fieldClass} mt-2`}
          />
        ) : null}
      </div>

      <div>
        <label className={labelClass}>Onde ela encaixa</label>
        <select
          value={form.role}
          onChange={(event) => change('role', event.target.value as PieceRole)}
          className={fieldClass}
        >
          {ROLE_ORDER.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className={labelClass}>Largura</label>
          <input
            inputMode="decimal"
            value={form.width_mm}
            onChange={(event) => change('width_mm', event.target.value)}
            placeholder="mm"
            className={fieldClass}
          />
        </div>
        <div>
          <label className={labelClass}>Altura</label>
          <input
            inputMode="decimal"
            value={form.height_mm}
            onChange={(event) => change('height_mm', event.target.value)}
            placeholder="mm"
            className={fieldClass}
          />
        </div>
        <div>
          <label className={labelClass}>Espessura</label>
          <input
            inputMode="decimal"
            value={form.depth_mm}
            onChange={(event) => change('depth_mm', event.target.value)}
            placeholder="mm"
            className={fieldClass}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={handleFillFromModule}
        className="w-full rounded-md border border-dashed border-slate-300 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-500 hover:text-slate-900"
      >
        Preencher com a medida do vão ({ROLE_LABELS[form.role].toLowerCase()})
      </button>

      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <label className={labelClass}>Material</label>
          <select
            value={form.material_id}
            onChange={(event) => change('material_id', event.target.value)}
            className={fieldClass}
          >
            {materials.map((material) => (
              <option key={material.id} value={material.id}>
                {material.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Qtd.</label>
          <input
            inputMode="numeric"
            value={form.quantity}
            onChange={(event) => change('quantity', event.target.value)}
            className={fieldClass}
          />
        </div>
      </div>

      {errors.length > 0 ? (
        <ul className="space-y-1 rounded-md bg-red-50 p-3 text-xs text-red-600">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}

      <button
        type="submit"
        className="w-full rounded-md bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
      >
        Adicionar peça
      </button>
    </form>
  );
}
