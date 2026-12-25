/**
 * Configurações: a marcenaria (que assina a proposta) e os materiais e
 * ferragens com o preço de custo do próprio usuário.
 *
 * Itens do catálogo base são de leitura: para usar outro preço, o usuário cria
 * uma cópia dele. Assim o base continua igual para todos e cada um tem o seu.
 */
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  createHardware,
  createMaterial,
  deleteHardware,
  deleteMaterial,
  updateHardware,
  updateMaterial,
} from '../lib/catalogStore';
import { formatCurrency } from '../lib/format';
import type { BusinessInfo } from '../lib/report';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { loadPortfolioSlug, savePortfolioSlug, slugify, slugifyTyping } from '../lib/profileStore';
import { inviteTeamMember, loadTeamMembers, removeTeamMember } from '../lib/subscription';
import type { TeamMember } from '../lib/subscription';
import type { Hardware, HardwareUnitType, Material, MaterialType } from '../types';

export type SettingsTab = 'marcenaria' | 'materiais' | 'ferragens' | 'equipe';

interface SettingsDialogProps {
  initialTab: SettingsTab;
  materials: Material[];
  hardware: Hardware[];
  business: BusinessInfo;
  /** Aba "Equipe" só faz sentido no plano Empresarial (convidar usuários). */
  showTeamTab: boolean;
  onSaveBusiness: (business: BusinessInfo) => Promise<void>;
  onCatalogChanged: () => void;
  onClose: () => void;
}

const BASE_TABS: { id: SettingsTab; label: string }[] = [
  { id: 'marcenaria', label: 'Meus dados' },
  { id: 'materiais', label: 'Materiais' },
  { id: 'ferragens', label: 'Ferragens' },
];

/** Convidar por e-mail: quem entrar com esse e-mail passa a usar o catálogo e a cota da conta. */
function TeamTab() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    setLoading(true);
    setMembers(await loadTeamMembers());
    setLoading(false);
  }

  useEffect(() => {
    void reload();
  }, []);

  async function handleInvite(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await inviteTeamMember(email);
      setEmail('');
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível convidar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(id: string) {
    setBusy(true);
    try {
      await removeTeamMember(id);
      await reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        Convide colegas pelo e-mail deles. Quando fizerem login (ou criarem a conta) com esse mesmo
        e-mail, passam a usar o catálogo de materiais/ferragens e a cota de IA da sua conta — até 5
        pessoas no total.
      </p>
      <form onSubmit={(event) => void handleInvite(event)} className="flex gap-2">
        <input
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="email@colega.com"
          className={`${inputClass} flex-1`}
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
        >
          Convidar
        </button>
      </form>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-slate-400">Carregando…</p>
      ) : members.length === 0 ? (
        <p className="text-sm text-slate-400">Ninguém convidado ainda.</p>
      ) : (
        <ul className="space-y-2">
          {members.map((member) => (
            <li key={member.id} className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-sm">
              <span className="text-slate-800">{member.invitedEmail}</span>
              <span className="flex items-center gap-3">
                <span className={member.status === 'active' ? 'text-xs text-emerald-600' : 'text-xs text-amber-600'}>
                  {member.status === 'active' ? 'Ativo' : 'Aguardando login'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemove(member.id)}
                  disabled={busy}
                  className="text-xs font-medium text-red-500 hover:text-red-700"
                >
                  Remover
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const inputClass = 'rounded-md border border-slate-300 px-2.5 py-1.5 text-sm';

function parseNumber(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (normalized === '') return NaN;
  return Number(normalized);
}

/** Campo numérico que só grava ao sair dele — não a cada tecla. */
function CommitNumber({
  value,
  onCommit,
  ariaLabel,
  width = 'w-24',
}: {
  value: number;
  onCommit: (value: number) => void;
  ariaLabel: string;
  width?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  function commit() {
    const parsed = parseNumber(text);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setText(String(value));
      return;
    }
    if (parsed !== value) onCommit(parsed);
  }

  return (
    <input
      inputMode="decimal"
      value={text}
      aria-label={ariaLabel}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
      className={`${width} ${inputClass} text-right`}
    />
  );
}

function BusinessTab({
  business,
  onSave,
}: {
  business: BusinessInfo;
  onSave: (business: BusinessInfo) => Promise<void>;
}) {
  const [draft, setDraft] = useState(business);
  const [slug, setSlug] = useState('');
  const [savedSlug, setSavedSlug] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadPortfolioSlug().then((value) => {
      setSlug(value);
      setSavedSlug(value);
    });
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus('saving');
    setError(null);
    try {
      await onSave(draft);
      // Só mexe no endereço quando ele mudou: quem não usa portfólio não depende da fase7.sql.
      if (slug !== savedSlug) {
        const clean = slugify(slug);
        await savePortfolioSlug(clean);
        setSlug(clean);
        setSavedSlug(clean);
      }
      setStatus('saved');
    } catch (cause) {
      setStatus('idle');
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar.');
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-sm text-slate-500">
        Estes dados aparecem no topo da proposta e no PDF que o cliente recebe.
      </p>
      {(
        [
          ['name', 'Seu nome ou da sua marcenaria', 'Ex.: João Silva ou Marcenaria Silva'],
          ['phone', 'Telefone / WhatsApp', '(11) 99999-9999'],
          ['city', 'Cidade', 'Ex.: Campinas – SP'],
        ] as const
      ).map(([key, label, placeholder]) => (
        <label key={key} className="block text-sm font-medium text-slate-700">
          {label}
          <input
            value={draft[key]}
            placeholder={placeholder}
            onChange={(event) => {
              setStatus('idle');
              setDraft((prev) => ({ ...prev, [key]: event.target.value }));
            }}
            className={`${inputClass} mt-1 w-full`}
          />
        </label>
      ))}
      {isSupabaseConfigured ? (
      <label className="block text-sm font-medium text-slate-700">
        Endereço do seu portfólio público (opcional)
        <div className="mt-1 flex items-center gap-1 text-sm text-slate-500 max-sm:flex-wrap">
          <span className="break-all">{window.location.host}/portfolio/</span>
          <input
            value={slug}
            onChange={(event) => {
              setStatus('idle');
              setSlug(slugifyTyping(event.target.value));
            }}
            placeholder="marcenaria-silva"
            className={`${inputClass} min-w-0 flex-1 max-sm:basis-full`}
          />
        </div>
        <span className="mt-1 block text-xs font-normal text-slate-500">
          Depois de publicar uma proposta, marque "Mostrar no meu portfólio" para ela aparecer lá (sem preço).
        </span>
      </label>
      ) : null}
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <button
        type="submit"
        disabled={status === 'saving'}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
      >
        {status === 'saving' ? 'Salvando…' : status === 'saved' ? 'Salvo ✓' : 'Salvar'}
      </button>
    </form>
  );
}

function MaterialsTab({
  materials,
  onChanged,
}: {
  materials: Material[];
  onChanged: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    thickness: '18',
    price: '',
    width: '2750',
    height: '1850',
    type: 'mdf' as MaterialType,
  });

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir.');
    }
  }

  function handleCreate(event: FormEvent) {
    event.preventDefault();
    const thickness = parseNumber(form.thickness);
    const price = parseNumber(form.price);
    const width = parseNumber(form.width);
    const height = parseNumber(form.height);
    if (
      form.name.trim() === '' ||
      ![thickness, price, width, height].every((n) => Number.isFinite(n) && n >= 0) ||
      thickness <= 0 ||
      width <= 0 ||
      height <= 0
    ) {
      setError('Preencha nome, espessura, preço e o tamanho da chapa com números válidos.');
      return;
    }
    void run(async () => {
      await createMaterial({
        name: form.name.trim(),
        thickness_mm: thickness,
        cost_per_sheet: price,
        sheet_width_mm: width,
        sheet_height_mm: height,
        type: form.type,
      });
      setForm((prev) => ({ ...prev, name: '', price: '' }));
    });
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleCreate} className="space-y-2 rounded-lg bg-slate-50 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Novo material</p>
        <div className="grid grid-cols-6 gap-2">
          <input
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            placeholder="Nome (ex.: MDF Carvalho 18mm)"
            className={`${inputClass} col-span-6`}
          />
          <input
            value={form.thickness}
            onChange={(event) => setForm((prev) => ({ ...prev, thickness: event.target.value }))}
            placeholder="Espessura"
            aria-label="Espessura em mm"
            className={`${inputClass} col-span-2`}
          />
          <input
            value={form.price}
            onChange={(event) => setForm((prev) => ({ ...prev, price: event.target.value }))}
            placeholder="R$ por chapa"
            aria-label="Preço da chapa"
            className={`${inputClass} col-span-2`}
          />
          <select
            value={form.type}
            onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value as MaterialType }))}
            className={`${inputClass} col-span-2`}
          >
            <option value="mdf">MDF</option>
            <option value="mdp">MDP</option>
            <option value="t-mdf">T-MDF</option>
          </select>
          <input
            value={form.width}
            onChange={(event) => setForm((prev) => ({ ...prev, width: event.target.value }))}
            aria-label="Largura da chapa em mm"
            className={`${inputClass} col-span-3`}
          />
          <input
            value={form.height}
            onChange={(event) => setForm((prev) => ({ ...prev, height: event.target.value }))}
            aria-label="Altura da chapa em mm"
            className={`${inputClass} col-span-3`}
          />
        </div>
        <p className="text-xs text-slate-400">Tamanho da chapa em mm (largura e altura).</p>
        <button
          type="submit"
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700"
        >
          Adicionar material
        </button>
      </form>

      {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p> : null}

      <ul className="divide-y divide-slate-100">
        {materials.map((material) => {
          const own = Boolean(material.owner_id);
          return (
            <li key={material.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <span className="min-w-0 flex-1 max-sm:basis-full">
                <span className="block truncate text-sm font-medium text-slate-800">{material.name}</span>
                <span className="block text-xs text-slate-500">
                  {material.thickness_mm}mm · chapa {material.sheet_width_mm}×{material.sheet_height_mm}
                  {own ? '' : ' · catálogo base'}
                </span>
              </span>
              {own ? (
                <>
                  <CommitNumber
                    value={material.cost_per_sheet}
                    ariaLabel={`Preço da chapa de ${material.name}`}
                    onCommit={(price) =>
                      run(() =>
                        updateMaterial(material.id, {
                          name: material.name,
                          thickness_mm: material.thickness_mm,
                          cost_per_sheet: price,
                          sheet_width_mm: material.sheet_width_mm,
                          sheet_height_mm: material.sheet_height_mm,
                          type: material.type,
                        }),
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => run(() => deleteMaterial(material.id))}
                    className="text-xs font-medium text-red-500 hover:text-red-700"
                  >
                    Apagar
                  </button>
                </>
              ) : (
                <>
                  <span className="text-sm text-slate-500">{formatCurrency(material.cost_per_sheet)}</span>
                  <button
                    type="button"
                    onClick={() =>
                      run(() =>
                        createMaterial({
                          name: `${material.name} (meu preço)`,
                          thickness_mm: material.thickness_mm,
                          cost_per_sheet: material.cost_per_sheet,
                          sheet_width_mm: material.sheet_width_mm,
                          sheet_height_mm: material.sheet_height_mm,
                          type: material.type,
                        }),
                      )
                    }
                    className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Copiar e mudar o preço
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HardwareTab({
  hardware,
  onChanged,
}: {
  hardware: Hardware[];
  onChanged: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', price: '', unit: 'pç' as HardwareUnitType });

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir.');
    }
  }

  function handleCreate(event: FormEvent) {
    event.preventDefault();
    const price = parseNumber(form.price);
    if (form.name.trim() === '' || !Number.isFinite(price) || price < 0) {
      setError('Informe o nome e um preço válido.');
      return;
    }
    void run(async () => {
      await createHardware({ name: form.name.trim(), unit_cost: price, unit_type: form.unit });
      setForm((prev) => ({ ...prev, name: '', price: '' }));
    });
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleCreate} className="space-y-2 rounded-lg bg-slate-50 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Nova ferragem</p>
        <div className="flex gap-2">
          <input
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            placeholder="Nome (ex.: Dobradiça 35mm)"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <input
            value={form.price}
            onChange={(event) => setForm((prev) => ({ ...prev, price: event.target.value }))}
            placeholder="R$"
            aria-label="Preço"
            className={`${inputClass} w-24`}
          />
          <select
            value={form.unit}
            onChange={(event) => setForm((prev) => ({ ...prev, unit: event.target.value as HardwareUnitType }))}
            className={inputClass}
          >
            <option value="pç">por peça</option>
            <option value="par">por par</option>
            <option value="metro">por metro</option>
          </select>
        </div>
        <button
          type="submit"
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700"
        >
          Adicionar ferragem
        </button>
      </form>

      {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p> : null}

      <ul className="divide-y divide-slate-100">
        {hardware.map((item) => {
          const own = Boolean(item.owner_id);
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <span className="min-w-0 flex-1 max-sm:basis-full">
                <span className="block truncate text-sm font-medium text-slate-800">{item.name}</span>
                <span className="block text-xs text-slate-500">
                  por {item.unit_type}
                  {own ? '' : ' · catálogo base'}
                </span>
              </span>
              {own ? (
                <>
                  <CommitNumber
                    value={item.unit_cost}
                    ariaLabel={`Preço de ${item.name}`}
                    onCommit={(price) =>
                      run(() =>
                        updateHardware(item.id, {
                          name: item.name,
                          unit_cost: price,
                          unit_type: item.unit_type,
                        }),
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => run(() => deleteHardware(item.id))}
                    className="text-xs font-medium text-red-500 hover:text-red-700"
                  >
                    Apagar
                  </button>
                </>
              ) : (
                <>
                  <span className="text-sm text-slate-500">{formatCurrency(item.unit_cost)}</span>
                  <button
                    type="button"
                    onClick={() =>
                      run(() =>
                        createHardware({
                          name: `${item.name} (meu preço)`,
                          unit_cost: item.unit_cost,
                          unit_type: item.unit_type,
                        }),
                      )
                    }
                    className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Copiar e mudar o preço
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SettingsDialog({
  initialTab,
  materials,
  hardware,
  business,
  showTeamTab,
  onSaveBusiness,
  onCatalogChanged,
  onClose,
}: SettingsDialogProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const TABS = showTeamTab ? [...BASE_TABS, { id: 'equipe' as const, label: 'Equipe' }] : BASE_TABS;

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 max-sm:p-0"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-label="Configurações"
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl max-sm:h-full max-sm:max-h-none max-sm:rounded-none"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 max-sm:px-3">
          <div className="flex min-w-0 gap-1 overflow-x-auto [&>button]:shrink-0 [&>button]:whitespace-nowrap">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  tab === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 text-sm text-slate-500 hover:text-slate-900"
          >
            Fechar
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 max-sm:p-4">
          {tab === 'marcenaria' ? <BusinessTab business={business} onSave={onSaveBusiness} /> : null}
          {tab === 'materiais' ? <MaterialsTab materials={materials} onChanged={onCatalogChanged} /> : null}
          {tab === 'ferragens' ? <HardwareTab hardware={hardware} onChanged={onCatalogChanged} /> : null}
          {tab === 'equipe' && showTeamTab ? <TeamTab /> : null}
        </div>
      </div>
    </div>
  );
}
