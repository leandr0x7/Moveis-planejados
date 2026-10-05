/** Aba "Agenda": visitas, medições, cortes, montagens e entregas, por data e por obra. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  EVENT_KINDS,
  OpsUnavailableError,
  addEvent,
  deleteEvent,
  listEvents,
  setEventDone,
} from '../lib/opsStore';
import type { EventKind, ProjectEvent } from '../lib/opsStore';
import type { ProjectSummary } from '../lib/projectStorage';

const input = 'rounded-md border border-slate-300 px-2.5 py-1.5 text-sm';

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function dayLabel(iso: string): string {
  const date = new Date(`${iso}T12:00:00`);
  const diff = Math.round((date.getTime() - new Date(`${today()}T12:00:00`).getTime()) / 86_400_000);
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
  if (diff === 0) return `Hoje · ${weekday}`;
  if (diff === 1) return `Amanhã · ${weekday}`;
  if (diff < 0) return `Atrasado · ${weekday}`;
  return weekday;
}

export function AgendaPanel({ projects }: { projects: ProjectSummary[] }) {
  const [events, setEvents] = useState<ProjectEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ projectId: '', kind: 'medicao' as EventKind, date: today(), title: '' });
  const [showDone, setShowDone] = useState(false);

  const reload = useCallback(async () => {
    try {
      setEvents(await listEvents());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a agenda.');
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const projectName = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects]);

  const grouped = useMemo(() => {
    const visible = events.filter((event) => showDone || !event.done);
    const byDay = new Map<string, ProjectEvent[]>();
    for (const event of visible) byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]);
    return [...byDay].sort(([a], [b]) => a.localeCompare(b));
  }, [events, showDone]);

  async function run(action: () => Promise<void>) {
    try {
      await action();
      await reload();
    } catch (cause) {
      setError(cause instanceof OpsUnavailableError || cause instanceof Error ? cause.message : 'Falhou.');
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const projectId = form.projectId || projects[0]?.id;
    if (!projectId) return;
    void run(async () => {
      await addEvent({ projectId, kind: form.kind, title: form.title, date: form.date, notes: '' });
      setForm((current) => ({ ...current, title: '' }));
    });
  }

  return (
    <div className="mt-8">
      <form
        onSubmit={handleSubmit}
        className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-4"
      >
        <label className="text-xs text-slate-600">
          Obra
          <select
            value={form.projectId || projects[0]?.id || ''}
            onChange={(event) => setForm({ ...form, projectId: event.target.value })}
            className={`${input} mt-0.5 block max-w-[14rem]`}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          O quê
          <select
            value={form.kind}
            onChange={(event) => setForm({ ...form, kind: event.target.value as EventKind })}
            className={`${input} mt-0.5 block`}
          >
            {EVENT_KINDS.map((kind) => (
              <option key={kind.id} value={kind.id}>
                {kind.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Data
          <input
            type="date"
            required
            value={form.date}
            onChange={(event) => setForm({ ...form, date: event.target.value })}
            className={`${input} mt-0.5 block`}
          />
        </label>
        <label className="min-w-[10rem] flex-1 text-xs text-slate-600">
          Observação
          <input
            value={form.title}
            maxLength={120}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            placeholder="Ex.: levar trena e nível"
            className={`${input} mt-0.5 block w-full`}
          />
        </label>
        <button
          type="submit"
          disabled={projects.length === 0}
          className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
        >
          Agendar
        </button>
      </form>

      {projects.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Salve um projeto primeiro para agendar a obra dele.</p>
      ) : null}
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      <label className="mt-4 flex items-center gap-2 text-xs text-slate-600">
        <input type="checkbox" checked={showDone} onChange={(event) => setShowDone(event.target.checked)} className="accent-slate-900" />
        Mostrar concluídos
      </label>

      {grouped.length === 0 && !error ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-sm text-slate-500">
          Nada agendado. Marque medições, cortes, montagens e entregas para não perder prazo.
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {grouped.map(([date, items]) => (
            <section key={date}>
              <h3
                className={`text-xs font-semibold uppercase tracking-wide ${
                  date < today() && items.some((item) => !item.done) ? 'text-red-600' : 'text-slate-500'
                }`}
              >
                {dayLabel(date)}
              </h3>
              <ul className="mt-1.5 space-y-1.5">
                {items.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={(event) => void run(() => setEventDone(item.id, event.target.checked))}
                      aria-label="Concluído"
                      className="accent-emerald-600"
                    />
                    <span className={`min-w-0 flex-1 ${item.done ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                      <strong>{EVENT_KINDS.find((kind) => kind.id === item.kind)?.label}</strong> ·{' '}
                      {projectName.get(item.projectId) ?? 'Obra'}
                      {item.title ? <span className="block text-xs text-slate-500">{item.title}</span> : null}
                    </span>
                    <button type="button" onClick={() => void run(() => deleteEvent(item.id))} className="text-xs text-red-500 hover:text-red-700">
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
