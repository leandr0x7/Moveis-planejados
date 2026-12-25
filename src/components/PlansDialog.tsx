/**
 * Tela de planos: Pro e Empresarial, cada um em 5 durações (1 a 24 meses),
 * com desconto maior quanto mais longo o período — igual à Hostinger.
 *
 * Escolher plano e duração só monta o preço aqui; quem decide de verdade o
 * que o usuário tem é o banco, depois que o Mercado Pago confirma o
 * pagamento (ver `supabase/functions/mp-webhook`).
 */
import { useState } from 'react';
import {
  BILLING_PERIODS_MONTHS,
  PAID_PLAN_ORDER,
  PERIOD_LABEL,
  PLAN_DEFS,
  TRIAL_AI_RENDERS,
  TRIAL_PROJECTS,
  formatBRL,
  priceForPeriod,
} from '../lib/plans';
import { askConfirm } from '../lib/ask';
import type { BillingPeriodMonths, PlanId } from '../lib/plans';
import { cancelSubscription, startCheckout } from '../lib/subscription';
import type { SubscriptionState } from '../lib/subscription';

interface PlansDialogProps {
  subscription: SubscriptionState;
  onClose: () => void;
  onChanged: () => void;
}

const STATUS_LABEL: Record<NonNullable<SubscriptionState['status']>, string> = {
  active: 'Ativa',
  pending: 'Pagamento em análise',
  paused: 'Pausada',
  canceled: 'Cancelada',
};

/** Resumo da conta: quem está logado, plano atual e quanto do teste grátis já foi usado. */
function AccountCard({ subscription }: { subscription: SubscriptionState }) {
  const isTrial = subscription.plan === 'gratis';
  const used = Math.min(subscription.trialUsed ?? 0, TRIAL_PROJECTS);
  const { limits } = subscription;
  return (
    <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">{subscription.email ?? 'Conta'}</p>
          <p className="text-base font-semibold text-slate-900">
            {PLAN_DEFS[subscription.plan].name}
            {subscription.isTeamMember ? ' (convidado da equipe)' : ''}
          </p>
        </div>
        {subscription.status ? (
          <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
            {STATUS_LABEL[subscription.status]}
            {subscription.currentPeriodEnd && subscription.status === 'active'
              ? ` · renova em ${new Date(subscription.currentPeriodEnd).toLocaleDateString('pt-BR')}`
              : ''}
          </span>
        ) : null}
      </div>

      {isTrial ? (
        <div className="mt-3">
          <div className="flex justify-between text-xs text-slate-600">
            <span>Projetos de teste usados</span>
            <span className="font-semibold">
              {subscription.trialUsed === null ? '…' : used} de {TRIAL_PROJECTS}
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full ${used >= TRIAL_PROJECTS ? 'bg-red-500' : 'bg-emerald-500'}`}
              style={{ width: `${(used / TRIAL_PROJECTS) * 100}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {used >= TRIAL_PROJECTS
              ? 'Seu teste grátis acabou. Assine um plano abaixo para continuar criando projetos — os que você já fez continuam salvos.'
              : `No teste você usa todas as funcionalidades e gera até ${TRIAL_AI_RENDERS} imagens de IA. Ao assinar, os privilégios do plano entram na sua conta assim que o Mercado Pago confirmar o pagamento.`}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-500">
          {limits.maxProjects === null ? 'Projetos ilimitados' : `Até ${limits.maxProjects} projetos salvos`} ·{' '}
          {limits.aiRenderDaily} imagens e {limits.aiTextDaily} textos de IA por dia
          {limits.seats > 1 ? ` · até ${limits.seats} usuários` : ''}
        </p>
      )}
    </div>
  );
}

export function PlansDialog({ subscription, onClose, onChanged }: PlansDialogProps) {
  const [periodMonths, setPeriodMonths] = useState<BillingPeriodMonths>(subscription.periodMonths ?? 1);
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);
  const [canceling, setCanceling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubscribe(plan: PlanId) {
    setError(null);
    setBusyPlan(plan);
    try {
      const checkoutUrl = await startCheckout(plan, periodMonths);
      window.location.href = checkoutUrl;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível abrir o checkout.');
      setBusyPlan(null);
    }
  }

  async function handleCancel() {
    const sure = await askConfirm({
      title: 'Cancelar a assinatura?',
      body: 'Ela continua valendo até o fim do período já pago.',
      action: 'Cancelar assinatura',
      danger: true,
    });
    if (!sure) return;
    setError(null);
    setCanceling(true);
    try {
      await cancelSubscription();
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível cancelar.');
    } finally {
      setCanceling(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Planos"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-base font-semibold text-slate-900">Minha conta e plano</h2>
          <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100" aria-label="Fechar">
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <AccountCard subscription={subscription} />

          <div className="mb-5 flex flex-wrap justify-center gap-1.5">
            {BILLING_PERIODS_MONTHS.map((months) => {
              const { discountPercent } = priceForPeriod('pro', months);
              return (
                <button
                  key={months}
                  type="button"
                  onClick={() => setPeriodMonths(months)}
                  aria-pressed={periodMonths === months}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    periodMonths === months
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 text-slate-600 hover:border-slate-400'
                  }`}
                >
                  {PERIOD_LABEL[months]}
                  {discountPercent > 0 ? (
                    <span className={periodMonths === months ? 'ml-1 text-emerald-300' : 'ml-1 text-emerald-600'}>
                      −{Math.round(discountPercent * 100)}%
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {PAID_PLAN_ORDER.map((planId) => {
              const plan = PLAN_DEFS[planId];
              const price = priceForPeriod(planId, periodMonths);
              const isCurrent = subscription.plan === planId && subscription.status === 'active';
              return (
                <div key={planId} className={`rounded-2xl border p-5 ${isCurrent ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'}`}>
                  <p className="text-sm font-semibold text-slate-900">{plan.name}</p>
                  <p className="text-xs text-slate-500">{plan.tagline}</p>

                  <div className="mt-3">
                    {price.discountPercent > 0 ? (
                      <div className="mb-1 flex items-center gap-2">
                        <span className="text-sm text-slate-400 line-through">{formatBRL(plan.monthlyPriceBRL)}</span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                          −{Math.round(price.discountPercent * 100)}%
                        </span>
                      </div>
                    ) : null}
                    <p className="flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold tracking-tight text-slate-900">{formatBRL(price.monthlyPriceBRL)}</span>
                      <span className="text-sm text-slate-500">/mês</span>
                    </p>
                    {price.discountPercent > 0 ? (
                      <p className="mt-1 text-xs font-semibold text-emerald-700">
                        Economize {formatBRL(plan.monthlyPriceBRL * periodMonths - price.totalPriceBRL)} em{' '}
                        {PERIOD_LABEL[periodMonths].toLowerCase()}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[11px] text-slate-400">
                      {periodMonths === 1
                        ? 'Cobrado todo mês'
                        : `${formatBRL(price.totalPriceBRL)} cobrados uma vez a cada ${PERIOD_LABEL[periodMonths].toLowerCase()}`}
                    </p>
                  </div>

                  <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex gap-1.5">
                        <span className="text-emerald-600">✓</span> {feature}
                      </li>
                    ))}
                  </ul>

                  {isCurrent ? (
                    <button
                      type="button"
                      onClick={() => void handleCancel()}
                      disabled={canceling}
                      className="mt-4 w-full rounded-md border border-red-200 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
                    >
                      {canceling ? 'Cancelando…' : 'Cancelar assinatura'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSubscribe(planId)}
                      disabled={busyPlan !== null}
                      className="mt-4 w-full rounded-md bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
                    >
                      {busyPlan === planId ? 'Abrindo checkout…' : 'Assinar'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {error ? <p className="mt-4 text-center text-xs text-red-600">{error}</p> : null}

          <p className="mt-5 text-center text-xs text-slate-400">
            Pagamento processado pelo Mercado Pago. A cobrança se repete automaticamente a cada período escolhido, até você cancelar.
          </p>
        </div>
      </div>
    </div>
  );
}
