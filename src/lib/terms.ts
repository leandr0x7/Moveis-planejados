/**
 * Condições comerciais da proposta: prazo, forma de pagamento, validade, o
 * que está incluído ou não e o aceite.
 *
 * É o que separa um orçamento de um número solto no WhatsApp: com prazo e
 * pagamento escritos, o cliente sabe o que está comprando e o marceneiro tem
 * um combinado por escrito. Só aparece na versão do cliente.
 */
export interface CommercialTerms {
  /** Prazo de produção e entrega, em dias úteis. `null` = não informar. */
  deliveryDays: number | null;
  /** Prazo da montagem no local, em dias úteis. `null` = não informar. */
  installDays: number | null;
  /** Entrada, de 0 a 100% do valor total. */
  downPaymentPercent: number;
  /** Em quantas parcelas iguais o saldo é pago (1 = tudo na entrega). */
  installments: number;
  validityDays: number;
  /** O que está incluído no valor, um item por linha. */
  inclusions: string;
  /** O que NÃO está incluído, um item por linha. */
  exclusions: string;
  /** Mostra o campo de aceite (assinatura e data) no fim da proposta. */
  requireAcceptance: boolean;
}

export const DEFAULT_TERMS: CommercialTerms = {
  deliveryDays: null,
  installDays: null,
  downPaymentPercent: 50,
  installments: 1,
  validityDays: 15,
  inclusions: '',
  exclusions: '',
  requireAcceptance: true,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(Math.max(n, min), max);
}

function days(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.min(Math.round(value), 365) : null;
}

/** Completa o que faltar (projetos antigos, banco sem a coluna) e limita os valores. */
export function normalizeTerms(value: Partial<CommercialTerms> | null | undefined): CommercialTerms {
  const v = value ?? {};
  return {
    deliveryDays: days(v.deliveryDays),
    installDays: days(v.installDays),
    downPaymentPercent: clampInt(v.downPaymentPercent, 0, 100, DEFAULT_TERMS.downPaymentPercent),
    installments: clampInt(v.installments, 1, 12, DEFAULT_TERMS.installments),
    validityDays: clampInt(v.validityDays, 1, 180, DEFAULT_TERMS.validityDays),
    inclusions: typeof v.inclusions === 'string' ? v.inclusions.slice(0, 1000) : '',
    exclusions: typeof v.exclusions === 'string' ? v.exclusions.slice(0, 1000) : '',
    requireAcceptance: v.requireAcceptance ?? DEFAULT_TERMS.requireAcceptance,
  };
}

export function isDefaultTerms(terms: CommercialTerms): boolean {
  return JSON.stringify(normalizeTerms(terms)) === JSON.stringify(DEFAULT_TERMS);
}

/** O bloco já pronto para a tela, o PDF e o link do cliente. */
export interface ReportTerms {
  lines: { label: string; value: string }[];
  inclusions: string[];
  exclusions: string[];
  acceptance: boolean;
}

function money(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function toLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.replace(/^[-•·*\s]+/, '').trim())
    .filter(Boolean)
    .slice(0, 12);
}

/** Descreve a forma de pagamento a partir do total, ex.: "Entrada de 50% (R$ 500,00) + saldo de R$ 500,00 na entrega". */
export function describePayment(total: number, terms: CommercialTerms): string {
  const down = Math.round((total * terms.downPaymentPercent) / 100 * 100) / 100;
  const balance = Math.round((total - down) * 100) / 100;
  if (terms.downPaymentPercent >= 100 || balance <= 0) return `À vista: ${money(total)}`;
  if (terms.downPaymentPercent <= 0) {
    return terms.installments === 1
      ? `${money(total)} na entrega`
      : `${terms.installments}× de ${money(Math.round((total / terms.installments) * 100) / 100)}`;
  }
  const rest =
    terms.installments === 1
      ? `saldo de ${money(balance)} na entrega`
      : `saldo de ${money(balance)} em ${terms.installments}× de ${money(Math.round((balance / terms.installments) * 100) / 100)}`;
  return `Entrada de ${terms.downPaymentPercent}% (${money(down)}) + ${rest}`;
}

export function buildReportTerms(total: number, terms: CommercialTerms): ReportTerms {
  const lines: ReportTerms['lines'] = [];
  if (terms.deliveryDays) lines.push({ label: 'Prazo de produção e entrega', value: `${terms.deliveryDays} dias úteis` });
  if (terms.installDays) lines.push({ label: 'Prazo de montagem', value: `${terms.installDays} dias úteis` });
  lines.push({ label: 'Forma de pagamento', value: describePayment(total, terms) });
  lines.push({ label: 'Validade da proposta', value: `${terms.validityDays} dias` });
  return {
    lines,
    inclusions: toLines(terms.inclusions),
    exclusions: toLines(terms.exclusions),
    acceptance: terms.requireAcceptance,
  };
}
