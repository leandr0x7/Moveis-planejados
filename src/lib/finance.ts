import type { ProjectPayment } from './opsStore';

/** Resumo financeiro de um projeto: o que combinou, recebeu, falta receber e o lucro real. */
export function summarizeProject(contracted: number, payments: ProjectPayment[]) {
  const received = payments.filter((p) => p.kind === 'receita' && p.paid).reduce((sum, p) => sum + p.amount, 0);
  const planned = payments.filter((p) => p.kind === 'receita' && !p.paid).reduce((sum, p) => sum + p.amount, 0);
  const costs = payments.filter((p) => p.kind === 'custo').reduce((sum, p) => sum + p.amount, 0);
  return {
    contracted,
    received,
    toReceive: Math.max(contracted - received, 0),
    planned,
    costs,
    // Lucro real: o que já entrou menos o que já saiu.
    profit: received - costs,
  };
}
