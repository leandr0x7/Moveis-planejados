// Espelho, no servidor, de `src/lib/plans.ts` (preço por plano e por período).
// Existe separado porque as Edge Functions do Deno não importam código de
// `src/`. Se mudar um valor aqui, muda lá também.
//
// É contra ESTA tabela que o webhook confere o que o Mercado Pago realmente
// cobrou, antes de liberar o plano — o valor que o navegador manda ao criar o
// checkout é só um pedido, nunca a fonte da verdade.

export type PlanId = 'pro' | 'empresarial';

const MONTHLY_PRICE_BRL: Record<PlanId, number> = {
  pro: 49.9,
  empresarial: 99.9,
};

export const BILLING_PERIODS_MONTHS = [1, 3, 6, 12, 24] as const;
export type BillingPeriodMonths = (typeof BILLING_PERIODS_MONTHS)[number];

const PERIOD_DISCOUNT: Record<BillingPeriodMonths, number> = {
  1: 0,
  3: 0.1,
  6: 0.2,
  12: 0.3,
  24: 0.4,
};

export function isPlanId(value: unknown): value is PlanId {
  return value === 'pro' || value === 'empresarial';
}

export function isPeriodMonths(value: unknown): value is BillingPeriodMonths {
  return typeof value === 'number' && (BILLING_PERIODS_MONTHS as readonly number[]).includes(value);
}

/** Total cobrado a cada ciclo, em reais, arredondado a centavos — igual ao cliente calcula. */
export function totalPriceBRL(plan: PlanId, periodMonths: BillingPeriodMonths): number {
  const base = MONTHLY_PRICE_BRL[plan];
  const discount = PERIOD_DISCOUNT[periodMonths];
  const monthly = Math.round(base * (1 - discount) * 100) / 100;
  return Math.round(monthly * periodMonths * 100) / 100;
}

/** Acha, dentro de 1 centavo de tolerância, qual (plano, período) corresponde a um valor cobrado. */
export function matchPlanFromCharge(
  amount: number,
): { plan: PlanId; periodMonths: BillingPeriodMonths } | null {
  for (const plan of ['pro', 'empresarial'] as const) {
    for (const periodMonths of BILLING_PERIODS_MONTHS) {
      if (Math.abs(totalPriceBRL(plan, periodMonths) - amount) < 0.01) {
        return { plan, periodMonths };
      }
    }
  }
  return null;
}
