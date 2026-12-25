/**
 * Preço de um projeto salvo com o catálogo de AGORA: o mesmo número que o editor
 * mostra ao abrir. O total gravado no banco é o do último salvamento e envelhece
 * quando muda o preço de uma chapa ou a regra de cálculo.
 */
import { suggestHardware } from './hardwareSuggest';
import { flattenPieces } from './modules';
import type { StoredModule } from './modules';
import { calculateQuote } from './quote';
import type { Hardware, HardwareSelection, Material, QuoteExtra } from '../types';

export interface PricingInputs {
  modules: StoredModule[];
  /** Vazio = automático, como no editor. */
  hardwareSelections: HardwareSelection[];
  extras: QuoteExtra[];
  profitMarginPercent: number;
}

/** `null` quando não dá para confiar na conta (sem peças, ou material fora do catálogo carregado). */
export function currentTotal(inputs: PricingInputs, materials: Material[], hardware: Hardware[]): number | null {
  const pieces = flattenPieces(inputs.modules);
  const known = new Set(materials.map((item) => item.id));
  if (pieces.length === 0 || pieces.some((piece) => !known.has(piece.material_id))) return null;
  return calculateQuote({
    pieces,
    materials,
    hardwareSelections:
      inputs.hardwareSelections.length > 0
        ? inputs.hardwareSelections
        : suggestHardware(inputs.modules, hardware, materials).map(({ hardware_id, quantity }) => ({ hardware_id, quantity })),
    hardwareCatalog: hardware,
    profitMarginPercent: inputs.profitMarginPercent,
    extras: inputs.extras,
  }).total;
}
