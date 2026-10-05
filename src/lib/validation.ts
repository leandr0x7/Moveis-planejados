/**
 * Regras de validação dimensional e de negócio.
 *
 * Todas as funções são puras e determinísticas: nunca lançam exceção,
 * sempre devolvem um `ValidationResult` para que a UI possa exibir todos
 * os erros de uma vez, sem interromper o fluxo do usuário.
 */
import type {
  ComponentInput,
  HardwareSelection,
  ModuleDimensions,
  ValidationResult,
} from '../types';

export const DIMENSION_LIMITS = {
  /** Menor medida aceitável para uma peça, em mm. Abaixo disso é considerado erro de digitação. */
  MIN_MM: 10,
  /** Maior medida aceitável para uma peça, em mm (chapas padrão de mercado raramente ultrapassam 2,75m). */
  MAX_MM: 4000,
} as const;

export const QUANTITY_LIMITS = {
  MIN: 1,
  MAX: 500,
} as const;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function pushDimensionErrors(
  errors: string[],
  label: string,
  value: number,
): void {
  if (!isFiniteNumber(value)) {
    errors.push(`${label} deve ser um número válido.`);
    return;
  }
  if (Number.isNaN(value)) {
    errors.push(`${label} não pode ser NaN.`);
    return;
  }
  if (value <= 0) {
    errors.push(`${label} deve ser maior que zero.`);
    return;
  }
  if (value < DIMENSION_LIMITS.MIN_MM) {
    errors.push(`${label} é menor que o mínimo permitido (${DIMENSION_LIMITS.MIN_MM}mm).`);
  }
  if (value > DIMENSION_LIMITS.MAX_MM) {
    errors.push(`${label} excede o máximo permitido (${DIMENSION_LIMITS.MAX_MM}mm).`);
  }
}

/**
 * Valida as dimensões e a quantidade de um componente de móvel antes de
 * ele ser adicionado ao projeto ou usado em cálculos de orçamento.
 */
export function validateComponentInput(input: ComponentInput): ValidationResult {
  const errors: string[] = [];

  if (!input.name || input.name.trim().length === 0) {
    errors.push('O nome da peça é obrigatório.');
  } else if (input.name.trim().length > 120) {
    errors.push('O nome da peça deve ter no máximo 120 caracteres.');
  }

  pushDimensionErrors(errors, 'Largura', input.width_mm);
  pushDimensionErrors(errors, 'Altura', input.height_mm);
  pushDimensionErrors(errors, 'Profundidade', input.depth_mm);

  if (!input.material_id || input.material_id.trim().length === 0) {
    errors.push('É necessário selecionar um material.');
  }

  if (!isFiniteNumber(input.quantity) || Number.isNaN(input.quantity)) {
    errors.push('Quantidade deve ser um número válido.');
  } else if (!Number.isInteger(input.quantity)) {
    errors.push('Quantidade deve ser um número inteiro.');
  } else if (input.quantity < QUANTITY_LIMITS.MIN) {
    errors.push(`Quantidade deve ser no mínimo ${QUANTITY_LIMITS.MIN}.`);
  } else if (input.quantity > QUANTITY_LIMITS.MAX) {
    errors.push(`Quantidade excede o máximo permitido (${QUANTITY_LIMITS.MAX}).`);
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Valida as medidas externas do módulo (a "caixa" do móvel). Além dos
 * limites gerais, garante que sobre vão interno depois de descontar as duas
 * laterais — sem isso o móvel não tem interior e nada encaixa.
 */
export function validateModuleDimensions(
  module: ModuleDimensions,
  thicknessMm: number,
): ValidationResult {
  const errors: string[] = [];

  pushDimensionErrors(errors, 'Largura do módulo', module.width_mm);
  pushDimensionErrors(errors, 'Altura do módulo', module.height_mm);
  pushDimensionErrors(errors, 'Profundidade do módulo', module.depth_mm);

  if (errors.length === 0) {
    const thickness = isFiniteNumber(thicknessMm) && thicknessMm > 0 ? thicknessMm : 18;
    const minimumWidth = thickness * 2 + DIMENSION_LIMITS.MIN_MM;
    const minimumHeight = thickness * 2 + DIMENSION_LIMITS.MIN_MM;

    if (module.width_mm < minimumWidth) {
      errors.push(
        `Largura do módulo deve ter ao menos ${Math.ceil(minimumWidth)}mm para sobrar vão interno com material de ${thickness}mm.`,
      );
    }
    if (module.height_mm < minimumHeight) {
      errors.push(
        `Altura do módulo deve ter ao menos ${Math.ceil(minimumHeight)}mm para sobrar vão interno com material de ${thickness}mm.`,
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Valida uma seleção de ferragem (id presente e quantidade positiva e inteira).
 */
export function validateHardwareSelection(selection: HardwareSelection): ValidationResult {
  const errors: string[] = [];

  if (!selection.hardware_id || selection.hardware_id.trim().length === 0) {
    errors.push('É necessário selecionar uma ferragem.');
  }

  if (!isFiniteNumber(selection.quantity) || Number.isNaN(selection.quantity)) {
    errors.push('Quantidade da ferragem deve ser um número válido.');
  } else if (selection.quantity <= 0) {
    errors.push('Quantidade da ferragem deve ser maior que zero.');
  } else if (!Number.isFinite(selection.quantity)) {
    errors.push('Quantidade da ferragem inválida.');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Valida a margem de lucro configurável (percentual). Aceita 0 (sem margem)
 * até 500% para cobrir qualquer política comercial razoável.
 */
export function validateProfitMargin(percent: number): ValidationResult {
  const errors: string[] = [];

  if (!isFiniteNumber(percent) || Number.isNaN(percent)) {
    errors.push('Margem de lucro deve ser um número válido.');
  } else if (percent < 0) {
    errors.push('Margem de lucro não pode ser negativa.');
  } else if (percent > 500) {
    errors.push('Margem de lucro excede o limite máximo permitido (500%).');
  }

  return { valid: errors.length === 0, errors };
}
