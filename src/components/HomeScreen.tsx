/**
 * Tela inicial: os projetos do usuário e o botão de começar um novo.
 *
 * É a única "porta de entrada" do sistema: tudo o mais (materiais, perfil da
 * marcenaria) é um botão daqui ou do topo do editor.
 */
import { useEffect, useMemo, useState } from 'react';
import { askConfirm, askText } from '../lib/ask';
import { signOut } from '../lib/auth';
import { formatCurrency, formatDate, matchesSearch } from '../lib/format';
import { getFurnitureType } from '../lib/furnitureTypes';
import {
  deleteProject,
  duplicateProject,
  listProjects,
  listUnreadResponses,
  markResponsesRead,
  renameProject,
  setProjectStage,
} from '../lib/projectStorage';
import { currentTotal } from '../lib/projectTotal';
import type { UnreadResponse } from '../lib/projectStorage';
import { STAGES, isSettled } from '../lib/clientStore';
import type { ProjectStage } from '../lib/clientStore';
import { AgendaPanel } from './AgendaPanel';
import { ClientsPanel } from './ClientsPanel';
import { FinancePanel } from './FinancePanel';
import type { ProjectSummary } from '../lib/projectStorage';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { useSession } from '../hooks/useSession';
import { HelpButton } from './HelpDialog';
import type { SettingsTab } from './SettingsDialog';
import { PLAN_DEFS, TRIAL_PROJECTS } from '../lib/plans';
import { isProjectLimitError } from '../lib/subscription';
import type { SubscriptionState } from '../lib/subscription';
import type { Hardware, Material } from '../types';

interface HomeScreenProps {
  /** Há um projeto em andamento na memória (não salvo ou já aberto). */
  draftName: string | null;
  onContinueDraft: () => void;
  onNew: () => void;
  onOpen: (projectId: string) => void;
  onOpenSettings: (tab: SettingsTab) => void;
  onOpenPlans: () => void;
  subscription: SubscriptionState;
  /** Catálogo atual, para o preço do card ser o mesmo que o editor mostra. */
  materials: Material[];
  hardware: Hardware[];
  onLimit: () => void;
  onDuplicated: () => void;
  onRenamed: (projectId: string, name: string) => void;
  onDeleted: (projectId: string) => void;
  onStageChanged: (projectId: string, stage: ProjectStage) => void;
  /** Muda a cada salvamento: a grade recarrega e o projeto novo aparece. */
  savedAt: string | null;
  /** O projeto em andamento tem alteração que ainda não foi para o banco. */
  draftUnsaved: boolean;
  /** Falha ao salvar ou ao abrir um projeto. */
  notice: string | null;
}

type HomeTab = 'projetos' | 'clientes' | 'agenda' | 'financeiro';

const TAB_HEADINGS: Record<HomeTab, [title: string, subtitle: string]> = {
  projetos: ['Seus projetos', 'Monte o móvel peça por peça, defina os valores e mostre ao cliente no ambiente dele.'],
  clientes: ['Clientes', 'Contatos e o que cada um já pediu.'],
  agenda: ['Agenda', 'Medições, entregas e montagens marcadas.'],
  financeiro: ['Financeiro', 'O que já entrou e o que falta receber de cada projeto.'],
};

export function HomeScreen({
  draftName,
  onContinueDraft,
  onNew,
  onOpen,
  onOpenSettings,
  onOpenPlans,
  subscription,
  materials,
  hardware,
  onLimit,
  onDuplicated,
  onRenamed,
  onDeleted,
  onStageChanged,
  savedAt,
  draftUnsaved,
  notice,
}: HomeScreenProps) {
  const trialUsed = Math.min(subscription.trialUsed ?? 0, TRIAL_PROJECTS);
  const trialLeft = TRIAL_PROJECTS - trialUsed;
  const { session } = useSession();
  const [saved, setProjects] = useState<ProjectSummary[]>([]);
  // Projeto fechado ou perdido fica com o valor combinado; os outros, com o preço de hoje.
  const projects = useMemo(
    () =>
      saved.map((project) =>
        project.pricing && !isSettled(project.stage)
          ? { ...project, totalCost: currentTotal(project.pricing, materials, hardware) ?? project.totalCost }
          : project,
      ),
    [saved, materials, hardware],
  );
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<HomeTab>('projetos');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<ProjectStage | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [unread, setUnread] = useState<UnreadResponse[]>([]);

  const user = session?.user ?? null;
  const email = user?.email ?? 'Sem conta (visitante)';
  const businessName = typeof user?.user_metadata?.business_name === 'string' ? user.user_metadata.business_name.trim() : '';
  const displayName = businessName || user?.email?.split('@')[0] || 'Visitante';
  // Cor fixa por pessoa, tirada do nome (como o avatar do Claude).
  const avatarColor = `hsl(${[...displayName].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360} 55% 45%)`;
  const planName = PLAN_DEFS[subscription.plan].name;
  const usage =
    subscription.plan === 'gratis'
      ? subscription.trialUsed === null
        ? ''
        : `${subscription.trialUsed} de ${TRIAL_PROJECTS} projetos`
      : subscription.currentPeriodEnd
        ? `renova ${formatDate(subscription.currentPeriodEnd)}`
        : '';

  function leave() {
    if (session) {
      void signOut();
      return;
    }
    // Visitante: volta para a tela de entrar.
    try {
      sessionStorage.removeItem('oficina-guest-mode');
    } catch {
      /* ignore */
    }
    window.location.reload();
  }

  async function handleStage(id: string, stage: ProjectStage) {
    const previous = saved;
    setProjects((current) => current.map((project) => (project.id === id ? { ...project, stage } : project)));
    try {
      await setProjectStage(id, stage);
      onStageChanged(id, stage);
    } catch (cause) {
      setProjects(previous);
      setError(cause instanceof Error ? cause.message : 'Não foi possível mudar a etapa.');
    }
  }

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    listProjects()
      .then((rows) => {
        if (!cancelled) setProjects(rows);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Falha ao listar projetos.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [savedAt]);

  async function runAction(id: string, success: string, action: () => Promise<void>) {
    setBusyId(id);
    setActionError(null);
    setDone(null);
    try {
      await action();
      setDone(success);
    } catch (cause) {
      if (cause instanceof Error && isProjectLimitError(cause)) {
        onLimit();
        setActionError('Você chegou no limite de projetos do seu plano.');
      } else setActionError(cause instanceof Error ? cause.message : 'Não foi possível concluir.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRename(project: ProjectSummary) {
    const name = await askText({ title: 'Novo nome do projeto', action: 'Renomear' }, project.name);
    if (!name || name === project.name) return;
    await runAction(project.id, `Projeto renomeado para "${name}".`, async () => {
      await renameProject(project.id, name);
      setProjects((current) => current.map((item) => (item.id === project.id ? { ...item, name } : item)));
      onRenamed(project.id, name);
    });
  }

  async function handleDuplicate(project: ProjectSummary) {
    if (
      subscription.plan === 'gratis' &&
      !(await askConfirm({
        title: `Duplicar "${project.name}"?`,
        body: 'A cópia conta como mais um projeto do teste grátis.',
        action: 'Duplicar',
      }))
    )
      return;
    await runAction(project.id, `Cópia de "${project.name}" criada.`, async () => {
      await duplicateProject(project.id, project.totalCost);
      setProjects(await listProjects());
      onDuplicated();
    });
  }

  async function handleDelete(project: ProjectSummary) {
    const sure = await askConfirm({
      title: `Excluir "${project.name}"?`,
      body: 'As peças, os ambientes, a agenda, os pagamentos e o link do cliente vão junto. Não dá para desfazer.',
      action: 'Excluir',
      danger: true,
    });
    if (!sure) return;
    await runAction(project.id, `"${project.name}" foi excluído.`, async () => {
      await deleteProject(project.id);
      setProjects((current) => current.filter((item) => item.id !== project.id));
      onDeleted(project.id);
    });
  }

  const shownProjects = projects.filter(
    (project) =>
      (stageFilter === null || project.stage === stageFilter) &&
      matchesSearch(query, project.name, project.clientName, getFurnitureType(project.furnitureType).name),
  );

  // Respostas novas do cliente (aprovou / pediu ajuste). Recarrega ao voltar para a aba.
  useEffect(() => {
    if (!isSupabaseConfigured || !session) return;
    const load = () => void listUnreadResponses().then(setUnread);
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [session]);

  function openResponse(response: UnreadResponse) {
    const ids = unread.filter((item) => item.projectId === response.projectId).map((item) => item.id);
    setUnread((current) => current.filter((item) => item.projectId !== response.projectId));
    void markResponsesRead(ids);
    onOpen(response.projectId);
  }

  function markAllRead() {
    void markResponsesRead(unread.map((item) => item.id));
    setUnread([]);
  }

  const adjustByProject = new Set(unread.filter((item) => item.status === 'ajuste').map((item) => item.projectId));
  const approvedByProject = new Set(unread.filter((item) => item.status === 'aprovado').map((item) => item.projectId));

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="relative mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4 max-md:px-4 max-md:py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">
              MP
            </div>
            <p className="text-base font-semibold text-slate-900">Móveis Planejados</p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <HelpButton topic="inicio" className="!text-sm !px-3 whitespace-nowrap" />
            {isSupabaseConfigured ? null : (
              <span
                className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700"
                title="Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para salvar e publicar."
              >
                modo local
              </span>
            )}
            {session ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setBellOpen((open) => !open)}
                  aria-expanded={bellOpen}
                  aria-label={unread.length ? `${unread.length} respostas novas de clientes` : 'Notificações'}
                  className="relative rounded-lg p-2 text-lg leading-none text-slate-600 hover:bg-slate-100"
                >
                  <span aria-hidden>🔔</span>
                  {unread.length ? (
                    <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                      {unread.length}
                    </span>
                  ) : null}
                </button>
                {bellOpen ? (
                  <>
                    <button type="button" aria-label="Fechar" className="fixed inset-0 z-30 cursor-default" onClick={() => setBellOpen(false)} />
                    <div className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl max-sm:-right-12">
                      <div className="flex items-center justify-between px-3 py-1.5">
                        <p className="text-sm font-semibold text-slate-900">Respostas dos clientes</p>
                        {unread.length ? (
                          <button type="button" onClick={markAllRead} className="text-xs text-slate-500 hover:text-slate-900">
                            Marcar como lidas
                          </button>
                        ) : null}
                      </div>
                      {unread.length === 0 ? (
                        <p className="px-3 py-4 text-sm text-slate-500">
                          Nada novo. Quando o cliente aprovar ou pedir ajuste pelo link da proposta, o aviso chega aqui.
                        </p>
                      ) : (
                        <ul className="max-h-96 overflow-y-auto">
                          {unread.map((item) => (
                            <li key={item.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setBellOpen(false);
                                  openResponse(item);
                                }}
                                className="w-full rounded-lg px-3 py-2 text-left hover:bg-slate-100"
                              >
                                <span className={`text-xs font-semibold ${item.status === 'ajuste' ? 'text-amber-700' : 'text-emerald-700'}`}>
                                  {item.status === 'ajuste' ? '✎ Pediu ajuste' : '✓ Aprovou'}
                                </span>
                                <span className="block text-sm text-slate-900">
                                  <b>{item.clientName}</b> · {item.projectName}
                                </span>
                                {item.message ? (
                                  <span className="mt-0.5 line-clamp-2 block text-xs text-slate-600">“{item.message}”</span>
                                ) : null}
                                <span className="text-[11px] text-slate-400">{formatDate(item.createdAt)}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
            {/* Conta no estilo "avatar · plano": o menu junta perfil, uso, plano e sair. */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 hover:bg-slate-100"
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                  style={{ background: avatarColor }}
                >
                  {displayName.charAt(0).toUpperCase()}
                </span>
                <span className="max-w-40 truncate font-medium text-slate-900 max-sm:hidden">{displayName}</span>
                <span className="text-slate-400 max-sm:hidden">· {planName}</span>
                <span aria-hidden className="text-xs text-slate-400">⌄</span>
              </button>
              {menuOpen ? (
                <>
                  <button
                    type="button"
                    aria-label="Fechar menu"
                    className="fixed inset-0 z-30 cursor-default"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    onClick={() => setMenuOpen(false)}
                    onKeyDown={(event) => event.key === 'Escape' && setMenuOpen(false)}
                    className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 text-sm shadow-xl [&>button]:flex [&>button]:w-full [&>button]:items-center [&>button]:gap-3 [&>button]:rounded-lg [&>button]:px-3 [&>button]:py-2 [&>button]:text-left [&>button]:text-slate-700 [&>button:hover]:bg-slate-100"
                  >
                    <p className="truncate px-3 pb-2 pt-1 text-xs text-slate-500">{email}</p>
                    <button type="button" role="menuitem" onClick={() => onOpenSettings('marcenaria')}>
                      <span aria-hidden>⚙</span> Meus dados
                    </button>
                    <button type="button" role="menuitem" onClick={() => onOpenSettings('materiais')}>
                      <span aria-hidden>▦</span> Materiais e preços
                    </button>
                    <button type="button" role="menuitem" onClick={onOpenPlans}>
                      <span aria-hidden>◔</span> Uso
                      <span className="ml-auto whitespace-nowrap text-xs text-slate-400">{usage}</span>
                    </button>
                    <hr className="my-1.5 border-slate-200" />
                    {subscription.plan !== 'empresarial' ? (
                      <button type="button" role="menuitem" onClick={onOpenPlans}>
                        <span aria-hidden>↑</span> Subir de plano
                      </button>
                    ) : null}
                    <button type="button" role="menuitem" onClick={onOpenPlans}>
                      <span aria-hidden>★</span> Conta e plano
                      <span className="ml-auto whitespace-nowrap text-xs text-slate-400">{planName}</span>
                    </button>
                    {isSupabaseConfigured ? (
                      <>
                        <hr className="my-1.5 border-slate-200" />
                        <button type="button" role="menuitem" onClick={leave}>
                          <span aria-hidden>⎋</span> {session ? 'Sair' : 'Entrar ou criar conta'}
                        </button>
                      </>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10 max-md:px-4 max-md:py-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{TAB_HEADINGS[tab][0]}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {TAB_HEADINGS[tab][1]}
            </p>
          </div>
          <button
            type="button"
            onClick={onNew}
            className="rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700"
          >
            + Novo projeto
          </button>
        </div>

        {isSupabaseConfigured && session && subscription.plan === 'gratis' && subscription.trialUsed !== null ? (
          <button
            type="button"
            onClick={onOpenPlans}
            className={`mt-6 flex w-full items-center justify-between rounded-xl border px-5 py-3 text-left text-sm transition ${
              trialLeft > 0
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                : 'border-red-200 bg-red-50 text-red-900 hover:bg-red-100'
            }`}
          >
            <span>
              {trialLeft > 0
                ? `Teste grátis: ${trialUsed} de ${TRIAL_PROJECTS} projetos usados, com todas as funcionalidades.`
                : 'Seu teste grátis acabou. Assine um plano para criar novos projetos.'}
            </span>
            <span className="font-semibold">Ver planos →</span>
          </button>
        ) : null}

        {adjustByProject.size ? (
          <button
            type="button"
            onClick={() => openResponse(unread.find((item) => item.status === 'ajuste')!)}
            className="mt-6 flex w-full items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3 text-left text-sm text-amber-900 transition hover:bg-amber-100"
          >
            <span>
              ✎ {adjustByProject.size === 1 ? 'Um cliente pediu ajuste na proposta' : `${adjustByProject.size} clientes pediram ajuste`}
              {': '}
              <b>{unread.find((item) => item.status === 'ajuste')?.projectName}</b>
            </span>
            <span className="shrink-0 font-semibold">Ver →</span>
          </button>
        ) : null}

        {notice ? (
          <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm text-red-700">{notice}</p>
        ) : null}

        {draftName ? (
          <button
            type="button"
            onClick={onContinueDraft}
            className="mt-6 flex w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-5 py-4 text-left transition hover:bg-blue-100"
          >
            <span>
              <span className={`block text-xs font-medium uppercase tracking-wide ${draftUnsaved ? 'text-amber-700' : 'text-blue-700'}`}>
                {draftUnsaved ? 'Em andamento · alterações não salvas' : 'Em andamento'}
              </span>
              <span className="block text-base font-semibold text-slate-900">{draftName}</span>
            </span>
            <span className="text-sm font-medium text-blue-700">Continuar →</span>
          </button>
        ) : null}

        {isSupabaseConfigured ? (
          <div className="mt-8 flex gap-1 overflow-x-auto border-b border-slate-200 [&>button]:shrink-0">
            {(['projetos', 'clientes', 'agenda', 'financeiro'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
                  tab === id ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {{ projetos: 'Projetos', clientes: 'Clientes', agenda: 'Agenda', financeiro: 'Financeiro' }[id]}
              </button>
            ))}
          </div>
        ) : null}

        {tab === 'clientes' ? <ClientsPanel projects={projects} onOpenProject={onOpen} /> : null}
        {tab === 'agenda' ? <AgendaPanel projects={projects} /> : null}
        {tab === 'financeiro' ? <FinancePanel projects={projects} /> : null}

        {tab === 'projetos' && projects.length > 0 ? (
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por projeto, cliente ou tipo de móvel"
            aria-label="Buscar projetos"
            className="mt-5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        ) : null}

        {tab === 'projetos' && projects.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStageFilter(null)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${stageFilter === null ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}
            >
              Todos · {projects.length}
            </button>
            {STAGES.map((stage) => {
              const inStage = projects.filter((project) => project.stage === stage.id);
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setStageFilter(stageFilter === stage.id ? null : stage.id)}
                  title={`${formatCurrency(inStage.reduce((sum, project) => sum + project.totalCost, 0))} em ${stage.label.toLowerCase()}`}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${stageFilter === stage.id ? 'bg-slate-900 text-white' : `${stage.badge}`}`}
                >
                  {stage.label} · {inStage.length}
                </button>
              );
            })}
          </div>
        ) : null}

        {loading ? <p className="mt-8 text-sm text-slate-400">Carregando projetos…</p> : null}
        {error ? <p className="mt-8 text-sm text-red-600">{error}</p> : null}
        {actionError ? <p role="alert" className="mt-4 text-sm text-red-600">{actionError}</p> : null}
        {done ? <p role="status" className="mt-4 text-sm text-emerald-700">{done}</p> : null}
        {tab === 'projetos' && projects.length > 0 && shownProjects.length === 0 ? (
          <p className="mt-6 text-sm text-slate-500">Nenhum projeto encontrado.</p>
        ) : null}

        {tab === 'projetos' && !loading && !error && isSupabaseConfigured && projects.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <p className="text-base font-medium text-slate-700">Nenhum projeto salvo ainda</p>
            <p className="mt-1 text-sm text-slate-500">Comece pelo primeiro móvel.</p>
          </div>
        ) : null}

        {tab === 'projetos' && projects.length > 0 ? (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shownProjects.map((project) => (
              <li key={project.id} className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-400 hover:shadow">
                <button
                  type="button"
                  onClick={() => {
                    const response = unread.find((item) => item.projectId === project.id);
                    if (response) openResponse(response);
                    else onOpen(project.id);
                  }}
                  className="block h-full w-full p-4 text-left"
                >
                  {adjustByProject.has(project.id) ? (
                    <span className="mb-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      ✎ Pediu ajuste
                    </span>
                  ) : approvedByProject.has(project.id) ? (
                    <span className="mb-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      ✓ Aprovou
                    </span>
                  ) : null}
                  <span className="block truncate text-base font-semibold text-slate-900">
                    {project.name}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {getFurnitureType(project.furnitureType).name}
                    {project.clientName ? ` · ${project.clientName}` : ''}
                  </span>
                  <span className="mt-4 flex items-baseline justify-between">
                    <span className="text-lg font-bold text-slate-900">
                      {formatCurrency(project.totalCost)}
                    </span>
                    <span className="text-xs text-slate-400">{formatDate(project.updatedAt)}</span>
                  </span>
                </button>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2">
                  <select
                    value={project.stage}
                    onChange={(event) => void handleStage(project.id, event.target.value as ProjectStage)}
                    aria-label="Etapa da venda"
                    className={`rounded-full border-none px-2.5 py-1 text-xs font-medium ${STAGES.find((stage) => stage.id === project.stage)?.badge ?? ''}`}
                  >
                    {STAGES.map((stage) => (
                      <option key={stage.id} value={stage.id}>
                        {stage.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2.5 text-xs font-medium text-slate-500 [&>button:disabled]:opacity-40">
                    <button type="button" disabled={busyId !== null} onClick={() => void handleRename(project)} className="hover:text-slate-900">
                      Renomear
                    </button>
                    <button type="button" disabled={busyId !== null} onClick={() => void handleDuplicate(project)} className="hover:text-slate-900">
                      {busyId === project.id ? 'Aguarde…' : 'Duplicar'}
                    </button>
                    <button type="button" disabled={busyId !== null} onClick={() => void handleDelete(project)} className="text-red-500 hover:text-red-700">
                      Excluir
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {!isSupabaseConfigured ? (
          <p className="mt-10 rounded-lg bg-white px-4 py-3 text-xs text-slate-500 shadow-sm">
            Você está no modo local: dá para montar, orçar e baixar o PDF, mas os projetos não são
            salvos. Configure o Supabase (veja o README) para salvar e publicar o link do cliente.
          </p>
        ) : null}
      </main>
    </div>
  );
}
