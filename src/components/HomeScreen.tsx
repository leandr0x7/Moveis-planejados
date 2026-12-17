/**
 * Tela inicial: os projetos do usuário e o botão de começar um novo.
 *
 * É a única "porta de entrada" do sistema: tudo o mais (materiais, perfil da
 * marcenaria) é um botão daqui ou do topo do editor.
 */
import { useEffect, useState } from 'react';
import { signOut } from '../lib/auth';
import { formatCurrency, formatDate } from '../lib/format';
import { getFurnitureType } from '../lib/furnitureTypes';
import { listProjects, setProjectStage } from '../lib/projectStorage';
import { STAGES } from '../lib/clientStore';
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
import type { SubscriptionState } from '../lib/subscription';

interface HomeScreenProps {
  /** Há um projeto em andamento na memória (não salvo ou já aberto). */
  draftName: string | null;
  onContinueDraft: () => void;
  onNew: () => void;
  onOpen: (projectId: string) => void;
  onOpenSettings: (tab: SettingsTab) => void;
  onOpenPlans: () => void;
  subscription: SubscriptionState;
}

export function HomeScreen({
  draftName,
  onContinueDraft,
  onNew,
  onOpen,
  onOpenSettings,
  onOpenPlans,
  subscription,
}: HomeScreenProps) {
  const trialLeft = Math.max(TRIAL_PROJECTS - subscription.trialUsed, 0);
  const { session } = useSession();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'projetos' | 'clientes' | 'agenda' | 'financeiro'>('projetos');
  const [stageFilter, setStageFilter] = useState<ProjectStage | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const user = session?.user ?? null;
  const email = user?.email ?? 'Sem conta (visitante)';
  const businessName = typeof user?.user_metadata?.business_name === 'string' ? user.user_metadata.business_name.trim() : '';
  const displayName = businessName || user?.email?.split('@')[0] || 'Visitante';
  // Cor fixa por pessoa, tirada do nome (como o avatar do Claude).
  const avatarColor = `hsl(${[...displayName].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360} 55% 45%)`;
  const planName = PLAN_DEFS[subscription.plan].name;
  const usage =
    subscription.plan === 'gratis'
      ? `${subscription.trialUsed} de ${TRIAL_PROJECTS} projetos`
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
    const previous = projects;
    setProjects((current) => current.map((project) => (project.id === id ? { ...project, stage } : project)));
    try {
      await setProjectStage(id, stage);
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
  }, []);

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
            <h1 className="text-2xl font-bold text-slate-900">Seus projetos</h1>
            <p className="mt-1 text-sm text-slate-500">
              Monte o móvel peça por peça, defina os valores e mostre ao cliente no ambiente dele.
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

        {isSupabaseConfigured && session && subscription.plan === 'gratis' ? (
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
                ? `Teste grátis: você ainda pode criar ${trialLeft} de ${TRIAL_PROJECTS} projetos com todas as funcionalidades.`
                : 'Seu teste grátis acabou. Assine um plano para criar novos projetos.'}
            </span>
            <span className="font-semibold">Ver planos →</span>
          </button>
        ) : null}

        {draftName ? (
          <button
            type="button"
            onClick={onContinueDraft}
            className="mt-6 flex w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-5 py-4 text-left transition hover:bg-blue-100"
          >
            <span>
              <span className="block text-xs font-medium uppercase tracking-wide text-blue-700">
                Em andamento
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
          <div className="mt-5 flex flex-wrap gap-2">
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

        {tab === 'projetos' && !loading && !error && isSupabaseConfigured && projects.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <p className="text-base font-medium text-slate-700">Nenhum projeto salvo ainda</p>
            <p className="mt-1 text-sm text-slate-500">Comece pelo primeiro móvel.</p>
          </div>
        ) : null}

        {tab === 'projetos' && projects.length > 0 ? (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.filter((project) => stageFilter === null || project.stage === stageFilter).map((project) => (
              <li key={project.id} className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-400 hover:shadow">
                <button
                  type="button"
                  onClick={() => onOpen(project.id)}
                  className="block h-full w-full p-4 text-left"
                >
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
                <div className="border-t border-slate-100 px-4 py-2">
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
