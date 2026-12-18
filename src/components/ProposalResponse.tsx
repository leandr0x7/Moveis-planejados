/**
 * Resposta do cliente à proposta publicada: aprovar ou pedir ajuste.
 *
 * - `ClientResponseForm` fica na página pública (`/p/:token`), sem login.
 * - `ClientResponsesList` fica no painel do marceneiro, na aba Proposta.
 */
import { useCallback, useEffect, useState } from 'react';
import { formatDate } from '../lib/format';
import { listProposalResponses, markResponsesRead, submitProposalResponse } from '../lib/projectStorage';
import type { ProposalResponse } from '../lib/projectStorage';

export function ClientResponseForm({ token, defaultName }: { token: string; defaultName: string }) {
  const [name, setName] = useState(defaultName);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'aprovado' | 'ajuste' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(status: 'aprovado' | 'ajuste') {
    if (!name.trim()) {
      setError('Informe seu nome.');
      return;
    }
    if (status === 'ajuste' && !message.trim()) {
      setError('Conte o que você gostaria de ajustar.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await submitProposalResponse(token, status, name, message);
      setDone(status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar agora.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
        <p className="text-sm font-semibold text-emerald-800">
          {done === 'aprovado' ? 'Proposta aprovada. Obrigado!' : 'Pedido de ajuste enviado. Já vamos te responder.'}
        </p>
      </section>
    );
  }

  return (
    <section id="resposta" className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-semibold text-slate-900">Sua resposta</h2>
      <p className="mt-0.5 text-xs text-slate-500">Aprove a proposta ou peça um ajuste: o marceneiro recebe na hora.</p>
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Seu nome"
        maxLength={120}
        className="mt-3 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
      />
      <textarea
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        placeholder="Mensagem (obrigatória se pedir ajuste)"
        rows={3}
        maxLength={1000}
        className="mt-2 w-full resize-none rounded-md border border-slate-300 px-3 py-2 text-sm"
      />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => void send('aprovado')}
          disabled={busy}
          className="flex-1 rounded-md bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          Aprovar proposta
        </button>
        <button
          type="button"
          onClick={() => void send('ajuste')}
          disabled={busy}
          className="flex-1 rounded-md border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          Pedir ajuste
        </button>
      </div>
      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
    </section>
  );
}

export function ClientResponsesList({ projectId }: { projectId: string | null }) {
  const [items, setItems] = useState<ProposalResponse[] | null>(null);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const rows = await listProposalResponses(projectId);
      setItems(rows);
      // Viu aqui = lida: some do sino da tela inicial.
      void markResponsesRead(rows.map((row) => row.id));
    } catch {
      setItems(null);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!projectId) return null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900">Respostas do cliente</h3>
        <button type="button" onClick={() => void reload()} disabled={loading} className="text-xs text-slate-500 hover:text-slate-800">
          {loading ? 'Buscando…' : 'Atualizar'}
        </button>
      </div>
      {items && items.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {items.map((item) => (
            <li key={item.id} className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <p>
                <span className={item.status === 'aprovado' ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                  {item.status === 'aprovado' ? 'Aprovou' : 'Pediu ajuste'}
                </span>{' '}
                · {item.clientName} · {formatDate(item.createdAt)}
              </p>
              {item.message ? <p className="mt-1 text-slate-600">“{item.message}”</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-slate-500">Quando o cliente aprovar ou pedir ajuste pelo link, aparece aqui.</p>
      )}
    </section>
  );
}
