/** Aba "Financeiro": quanto cada obra rendeu de verdade (recebido menos custos reais). */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { formatCurrency } from '../lib/format';
import {
  addPayment,
  deletePayment,
  listPayments,
  setPaymentPaid,
} from '../lib/opsStore';
import { summarizeProject } from '../lib/finance';
import type { PaymentKind, ProjectPayment } from '../lib/opsStore';
import type { ProjectSummary } from '../lib/projectStorage';

const input = 'rounded-md border border-slate-300 px-2.5 py-1.5 text-sm';

export function FinancePanel({ projects }: { projects: ProjectSummary[] }) {
  const [payments, setPayments] = useState<ProjectPayment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [projectId, setProjectId] = useState('');
  const [form, setForm] = useState({ kind: 'receita' as PaymentKind, description: '', amount: '', paid: true });

  const reload = useCallback(async () => {
    try {
      setPayments(await listPayments());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o financeiro.');
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const current = projects.find((project) => project.id === (projectId || projects[0]?.id));
  const own = useMemo(() => payments.filter((payment) => payment.projectId === current?.id), [payments, current]);
  const summary = summarizeProject(current?.totalCost ?? 0, own);

  const totals = useMemo(() => {
    let received = 0;
    let costs = 0;
    for (const payment of payments) {
      if (payment.kind === 'receita' && payment.paid) received += payment.amount;
      if (payment.kind === 'custo') costs += payment.amount;
    }
    return { received, costs, profit: received - costs };
  }, [payments]);

  async function run(action: () => Promise<void>) {
    try {
      await action();
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falhou.');
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const amount = Number(form.amount.replace(',', '.'));
    if (!current || !Number.isFinite(amount) || amount <= 0) return;
    void run(async () => {
      await addPayment({
        projectId: current.id,
        kind: form.kind,
        description: form.description,
        amount,
        dueDate: null,
        paid: form.kind === 'custo' ? true : form.paid,
      });
      setForm({ ...form, description: '', amount: '' });
    });
  }

  if (projects.length === 0) {
    return <p className="mt-8 text-sm text-slate-500">Salve um projeto para controlar o dinheiro dele.</p>;
  }

  const card = 'rounded-xl border border-slate-200 bg-white p-4';

  return (
    <div className="mt-8 space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={card}>
          <p className="text-xs text-slate-500">Recebido (todas as obras)</p>
          <p className="text-xl font-bold text-slate-900">{formatCurrency(totals.received)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-slate-500">Custos lançados</p>
          <p className="text-xl font-bold text-slate-900">{formatCurrency(totals.costs)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-slate-500">Lucro real</p>
          <p className={`text-xl font-bold ${totals.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
            {formatCurrency(totals.profit)}
          </p>
        </div>
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <section className={card}>
        <label className="text-xs text-slate-600">
          Obra
          <select
            value={current?.id ?? ''}
            onChange={(event) => setProjectId(event.target.value)}
            className={`${input} mt-0.5 block w-full max-w-sm`}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>

        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">Combinado</dt>
            <dd className="font-semibold">{formatCurrency(summary.contracted)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Recebido</dt>
            <dd className="font-semibold">{formatCurrency(summary.received)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Falta receber</dt>
            <dd className="font-semibold">{formatCurrency(summary.toReceive)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Lucro real até agora</dt>
            <dd className={`font-semibold ${summary.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatCurrency(summary.profit)}
            </dd>
          </div>
        </dl>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
          <select
            value={form.kind}
            onChange={(event) => setForm({ ...form, kind: event.target.value as PaymentKind })}
            aria-label="Tipo de lançamento"
            className={input}
          >
            <option value="receita">Entrada (cliente pagou)</option>
            <option value="custo">Custo (material, frete…)</option>
          </select>
          <input
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            placeholder={form.kind === 'receita' ? 'Ex.: sinal 50%' : 'Ex.: 3 chapas MDF'}
            maxLength={120}
            className={`${input} min-w-[10rem] flex-1`}
          />
          <input
            value={form.amount}
            onChange={(event) => setForm({ ...form, amount: event.target.value })}
            inputMode="decimal"
            placeholder="Valor R$"
            className={`${input} w-28`}
          />
          {form.kind === 'receita' ? (
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <input type="checkbox" checked={form.paid} onChange={(event) => setForm({ ...form, paid: event.target.checked })} className="accent-emerald-600" />
              Já recebi
            </label>
          ) : null}
          <button type="submit" className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700">
            Lançar
          </button>
        </form>

        {own.length > 0 ? (
          <ul className="mt-4 space-y-1.5">
            {own.map((payment) => (
              <li key={payment.id} className="flex items-center gap-3 rounded-md bg-slate-50 px-3 py-2 text-sm">
                <span className={`w-16 text-xs font-semibold ${payment.kind === 'receita' ? 'text-emerald-700' : 'text-red-600'}`}>
                  {payment.kind === 'receita' ? 'Entrada' : 'Custo'}
                </span>
                <span className="min-w-0 flex-1 truncate text-slate-700">{payment.description || '—'}</span>
                <span className="font-medium text-slate-900">{formatCurrency(payment.amount)}</span>
                {payment.kind === 'receita' ? (
                  <button
                    type="button"
                    onClick={() => void run(() => setPaymentPaid(payment.id, !payment.paid))}
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${payment.paid ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}
                  >
                    {payment.paid ? 'Recebido' : 'A receber'}
                  </button>
                ) : null}
                <button type="button" onClick={() => void run(() => deletePayment(payment.id))} className="text-xs text-red-500 hover:text-red-700">
                  Remover
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
