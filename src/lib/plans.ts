/**
 * Planos pagos: Pro e Empresarial, cada um em 5 durações (1, 3, 6, 12 ou 24
 * meses), com desconto maior quanto mais longo o período — igual ao que a
 * Hostinger faz nos planos de hospedagem.
 *
 * Este arquivo é só dado e cálculo puro (preço, desconto, rótulos). A verdade
 * sobre o que cada usuário TEM direito de fato mora no banco (`subscriptions`
 * e as funções SQL de `fase6.sql`): o cliente nunca decide sozinho se pode
 * criar mais um projeto ou gerar mais uma imagem, só mostra o aviso.
 *
 * Sem plano ativo, o usuário fica no "Teste grátis": TRIAL_PROJECTS projetos
 * com tudo liberado; depois disso precisa assinar.
 */
export type PlanId = 'gratis' | 'pro' | 'empresarial';

export interface PlanDef {
  id: PlanId;
  name: string;
  tagline: string;
  /** Preço de referência por mês, no plano de 1 mês (R$). */
  monthlyPriceBRL: number;
  features: string[];
}

/** Projetos que o teste grátis deixa criar (apagar não devolve). Igual a `plan_trial_projects()` em fase8.sql. */
export const TRIAL_PROJECTS = 3;

/** Imagens de IA no teste grátis, no total (não renova por dia). Igual a `plan_trial_ai_renders()` em fase10.sql. */
export const TRIAL_AI_RENDERS = 3;

export const PLAN_DEFS: Record<PlanId, PlanDef> = {
  gratis: {
    id: 'gratis',
    name: 'Teste grátis',
    tagline: 'Para conhecer o sistema',
    monthlyPriceBRL: 0,
    features: [
      `${TRIAL_PROJECTS} projetos de teste com todas as funcionalidades`,
      `${TRIAL_AI_RENDERS} imagens de IA no total`,
      '20 textos de IA por dia',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    tagline: 'Para o marceneiro autônomo',
    monthlyPriceBRL: 49.9,
    features: [
      'Até 10 projetos salvos',
      '8 imagens de IA por dia',
      '20 textos de IA por dia',
      '1 usuário',
    ],
  },
  empresarial: {
    id: 'empresarial',
    name: 'Empresarial',
    tagline: 'Para a marcenaria com equipe',
    monthlyPriceBRL: 99.9,
    features: [
      'Projetos ilimitados',
      '30 imagens de IA por dia',
      '80 textos de IA por dia',
      'Até 5 usuários na mesma conta',
      'Proposta sem marca do sistema',
    ],
  },
};

/** Planos pagos, na ordem em que aparecem na tela de preços. */
export const PAID_PLAN_ORDER: PlanId[] = ['pro', 'empresarial'];

export const BILLING_PERIODS_MONTHS = [1, 3, 6, 12, 24] as const;
export type BillingPeriodMonths = (typeof BILLING_PERIODS_MONTHS)[number];

/** Desconto sobre o preço mensal, quanto mais longo o período — como a Hostinger. */
const PERIOD_DISCOUNT: Record<BillingPeriodMonths, number> = {
  1: 0,
  3: 0.1,
  6: 0.2,
  12: 0.3,
  24: 0.4,
};

export const PERIOD_LABEL: Record<BillingPeriodMonths, string> = {
  1: '1 mês',
  3: '3 meses',
  6: '6 meses',
  12: '12 meses',
  24: '24 meses',
};

/** Ex.: mostra "R$ 49,90" em vez de "R$ 49,9". */
export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export interface PeriodPrice {
  periodMonths: BillingPeriodMonths;
  discountPercent: number;
  /** Preço mensal já com o desconto do período aplicado. */
  monthlyPriceBRL: number;
  /** Total cobrado de uma vez a cada ciclo (o valor real da cobrança). */
  totalPriceBRL: number;
}

/** Preço de um plano pago numa duração específica. Arredonda a centavos. */
export function priceForPeriod(plan: PlanId, periodMonths: BillingPeriodMonths): PeriodPrice {
  const base = PLAN_DEFS[plan].monthlyPriceBRL;
  const discountPercent = PERIOD_DISCOUNT[periodMonths];
  const monthlyPriceBRL = Math.round(base * (1 - discountPercent) * 100) / 100;
  const totalPriceBRL = Math.round(monthlyPriceBRL * periodMonths * 100) / 100;
  return { periodMonths, discountPercent, monthlyPriceBRL, totalPriceBRL };
}

export interface PlanLimits {
  /** `null` = sem limite. */
  maxProjects: number | null;
  /** Por dia nos planos pagos; no teste grátis é o total. */
  aiRenderDaily: number;
  aiTextDaily: number;
  /** Proposta ao cliente leva "gerado com [sistema]" quando true. */
  watermark: boolean;
  /** Quantos logins podem usar a mesma conta (dono + convidados). */
  seats: number;
}

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  gratis: { maxProjects: TRIAL_PROJECTS, aiRenderDaily: TRIAL_AI_RENDERS, aiTextDaily: 20, watermark: true, seats: 1 },
  pro: { maxProjects: 10, aiRenderDaily: 8, aiTextDaily: 20, watermark: true, seats: 1 },
  empresarial: { maxProjects: null, aiRenderDaily: 30, aiTextDaily: 80, watermark: false, seats: 5 },
};
