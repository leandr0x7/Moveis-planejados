/** Aba "Clientes" da tela inicial: cadastro simples e o histórico de projetos de cada um. */
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  createClientRecord,
  deleteClientRecord,
  listClients,
  updateClientRecord,
} from '../lib/clientStore';
import type { ClientInput, ClientRecord } from '../lib/clientStore';
import { askConfirm } from '../lib/ask';
import { formatCurrency, matchesSearch } from '../lib/format';
import type { ProjectSummary } from '../lib/projectStorage';

const EMPTY: ClientInput = { name: '', phone: '', email: '', notes: '' };
const input = 'w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm';

export function ClientsPanel({
  projects,
  onOpenProject,
}: {
  projects: ProjectSummary[];
  onOpenProject: (id: string) => void;
}) {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [editing, setEditing] = useState<{ id: string | null; data: ClientInput } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const shown = clients.filter((client) => matchesSearch(query, client.name, client.phone, client.email));

  const reload = useCallback(async () => setClients(await listClients()), []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!editing || !editing.data.name.trim()) return;
    // Telefone é opcional, mas se preenchido precisa ter dígitos de verdade:
    // "abc" não pode virar um link de WhatsApp quebrado (wa.me/55).
    const phoneDigits = editing.data.phone.replace(/\D/g, '');
    if (editing.data.phone.trim() && (phoneDigits.length < 10 || phoneDigits.length > 13)) {
      setError('Telefone inválido. Use DDD + número, ex.: (11) 98888-7777.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (editing.id) await updateClientRecord(editing.id, editing.data);
      else await createClientRecord(editing.data);
      setEditing(null);
      await reload();
    } catch (cause) {
      setError(
        cause instanceof Error && /relation|clients|schema cache/i.test(cause.message)
          ? 'O cadastro de clientes ainda não foi ativado no banco (rode supabase/fase7.sql).'
          : cause instanceof Error
            ? cause.message
            : 'Não foi possível salvar.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(client: ClientRecord) {
    const sure = await askConfirm({
      title: `Remover ${client.name}?`,
      body: 'Os projetos dele continuam salvos.',
      action: 'Remover',
      danger: true,
    });
    if (!sure) return;
    try {
      await deleteClientRecord(client.id);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover.');
    }
  }

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">Quem compra de você, com o histórico de propostas.</p>
        <button
          type="button"
          onClick={() => setEditing({ id: null, data: EMPTY })}
          className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700"
        >
          + Novo cliente
        </button>
      </div>

      {clients.length > 0 ? (
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar por nome, telefone ou e-mail"
          aria-label="Buscar clientes"
          className={`${input} mt-4 bg-white`}
        />
      ) : null}

      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      {editing ? (
        <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              required
              value={editing.data.name}
              onChange={(event) => setEditing({ ...editing, data: { ...editing.data, name: event.target.value } })}
              placeholder="Nome"
              className={input}
            />
            <input
              value={editing.data.phone}
              onChange={(event) => setEditing({ ...editing, data: { ...editing.data, phone: event.target.value } })}
              placeholder="Telefone / WhatsApp"
              className={input}
            />
            <input
              type="email"
              value={editing.data.email}
              onChange={(event) => setEditing({ ...editing, data: { ...editing.data, email: event.target.value } })}
              placeholder="E-mail"
              className={input}
            />
          </div>
          <textarea
            value={editing.data.notes}
            onChange={(event) => setEditing({ ...editing, data: { ...editing.data, notes: event.target.value } })}
            placeholder="Anotações (endereço da obra, preferências…)"
            rows={2}
            className={`${input} resize-none`}
          />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-md bg-slate-900 px-3.5 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
              Salvar
            </button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
              Cancelar
            </button>
          </div>
        </form>
      ) : null}

      {clients.length === 0 && !editing ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-sm text-slate-500">
          Nenhum cliente cadastrado. Cadastre aqui ou digite o nome na proposta.
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {shown.length === 0 && clients.length > 0 ? <li className="text-sm text-slate-500">Nenhum cliente encontrado.</li> : null}
          {shown.map((client) => {
            const own = projects.filter((project) => project.clientId === client.id);
            const closed = own.filter((project) => project.stage === 'fechado').reduce((sum, p) => sum + p.totalCost, 0);
            return (
              <li key={client.id} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{client.name}</p>
                    <p className="text-xs text-slate-500">{[client.phone, client.email].filter(Boolean).join(' · ') || 'Sem contato'}</p>
                    {client.notes ? <p className="mt-1 text-xs text-slate-500">{client.notes}</p> : null}
                  </div>
                  <div className="flex gap-3 text-xs">
                    {client.phone ? (
                      <a
                        href={`https://wa.me/55${client.phone.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-emerald-700 hover:underline"
                      >
                        WhatsApp
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setEditing({ id: client.id, data: { name: client.name, phone: client.phone, email: client.email, notes: client.notes } })}
                      className="font-medium text-slate-600 hover:text-slate-900"
                    >
                      Editar
                    </button>
                    <button type="button" onClick={() => void handleDelete(client)} className="font-medium text-red-500 hover:text-red-700">
                      Remover
                    </button>
                  </div>
                </div>
                {own.length > 0 ? (
                  <div className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-600">
                    <p className="mb-1">
                      {own.length} projeto(s){closed > 0 ? ` · ${formatCurrency(closed)} fechado` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {own.map((project) => (
                        <button
                          key={project.id}
                          type="button"
                          onClick={() => onOpenProject(project.id)}
                          className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-200"
                        >
                          {project.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
