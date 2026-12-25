/**
 * Catálogo do usuário: materiais e ferragens com o PREÇO DELE.
 *
 * O catálogo base (`owner_id` nulo) é o mesmo para todos e serve de ponto de
 * partida; cada usuário cria os seus itens, com o preço que paga no fornecedor
 * dele. Com o Supabase configurado, tudo vai para o banco (com RLS por dono);
 * sem ele, os itens próprios ficam no `localStorage`, para dar para orçar no
 * modo local.
 *
 * Itens do banco entram nos projetos por UUID — por isso o catálogo próprio
 * precisa estar no banco para o projeto poder ser salvo.
 */
import { LOCAL_HARDWARE, LOCAL_MATERIALS } from './catalogData';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import type { Hardware, HardwareUnitType, Material, MaterialType } from '../types';

const LOCAL_STORAGE_KEY = 'moveis:catalogo-proprio';
export const LOCAL_OWNER = 'local';

export interface LoadedCatalog {
  materials: Material[];
  hardware: Hardware[];
  source: 'supabase' | 'local';
}

export interface MaterialInput {
  name: string;
  thickness_mm: number;
  cost_per_sheet: number;
  sheet_width_mm: number;
  sheet_height_mm: number;
  type: MaterialType;
}

export interface HardwareInput {
  name: string;
  unit_cost: number;
  unit_type: HardwareUnitType;
}

interface LocalOwnCatalog {
  materials: Material[];
  hardware: Hardware[];
}

function readLocal(): LocalOwnCatalog {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return { materials: [], hardware: [] };
    const parsed = JSON.parse(raw) as Partial<LocalOwnCatalog>;
    return {
      materials: Array.isArray(parsed.materials) ? parsed.materials : [],
      hardware: Array.isArray(parsed.hardware) ? parsed.hardware : [],
    };
  } catch {
    return { materials: [], hardware: [] };
  }
}

function writeLocal(value: LocalOwnCatalog) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Sem armazenamento (janela privada): o item some ao recarregar, sem quebrar.
  }
}

function localId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`;
}

/** Próprios primeiro (o usuário procura o que ele mesmo cadastrou), depois a base. */
function ownFirst<T extends { name: string; owner_id?: string | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aOwn = a.owner_id ? 0 : 1;
    const bOwn = b.owner_id ? 0 : 1;
    if (aOwn !== bOwn) return aOwn - bOwn;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

async function requireUserId(): Promise<string> {
  if (!supabase) throw new Error('Supabase não configurado.');
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('Sessão expirada. Entre novamente.');
  return data.user.id;
}

/**
 * Material padrão de um projeto NOVO. Prefere um material-base de estrutura
 * (MDF/MDP branco de 15–18mm), não o item que o usuário acabou de cadastrar.
 * Antes caía em `materials[0]`, que — por "próprios primeiro" — virava o último
 * material criado: configuração silenciosa que o documento apontou.
 */
export function pickDefaultMaterialId(materials: Material[]): string {
  if (materials.length === 0) return '';
  const base = materials.filter((item) => !item.owner_id);
  const pool = base.length > 0 ? base : materials;
  const preferred =
    pool.find((item) => /branco/i.test(item.name) && item.thickness_mm >= 15 && item.thickness_mm <= 18) ??
    pool.find((item) => item.thickness_mm >= 15 && item.thickness_mm <= 18) ??
    pool[0];
  return preferred?.id ?? materials[0]?.id ?? '';
}

/**
 * Material do FUNDO (costas): o fundo não é estrutural e, na prática da oficina,
 * sai em chapa fina (6mm), bem mais barata que os 15–18mm da estrutura. Procura
 * uma chapa de até 6mm (preferindo MDF); se não houver nenhuma fina no catálogo,
 * devolve '' e o fundo continua no material da estrutura (comportamento antigo).
 */
export function pickBackMaterialId(materials: Material[]): string {
  const thin = materials.filter((item) => item.thickness_mm > 0 && item.thickness_mm <= 6);
  if (thin.length === 0) return '';
  const preferred =
    thin.find((item) => !item.owner_id && item.type === 'mdf') ??
    thin.find((item) => !item.owner_id) ??
    thin.find((item) => item.type === 'mdf') ??
    thin[0];
  return preferred?.id ?? '';
}

export async function loadCatalog(): Promise<LoadedCatalog> {
  if (isSupabaseConfigured && supabase) {
    const [materials, hardware] = await Promise.all([
      supabase.from('materials').select('*').order('name'),
      supabase.from('hardware').select('*').order('name'),
    ]);
    const materialRows = (materials.data ?? []) as Material[];
    const hardwareRows = (hardware.data ?? []) as Hardware[];
    // Banco vazio (seed não rodou): cai no catálogo de exemplo, como antes.
    if (!materials.error && !hardware.error && materialRows.length > 0 && hardwareRows.length > 0) {
      return {
        materials: ownFirst(materialRows.map(normalizeMaterial)),
        hardware: ownFirst(hardwareRows.map(normalizeHardware)),
        source: 'supabase',
      };
    }
  }

  const own = readLocal();
  return {
    materials: ownFirst([...own.materials, ...LOCAL_MATERIALS]),
    hardware: ownFirst([...own.hardware, ...LOCAL_HARDWARE]),
    source: 'local',
  };
}

// O Postgres devolve `numeric` como string em alguns clientes.
function normalizeMaterial(row: Material): Material {
  return {
    ...row,
    thickness_mm: Number(row.thickness_mm),
    cost_per_sheet: Number(row.cost_per_sheet),
    sheet_width_mm: Number(row.sheet_width_mm),
    sheet_height_mm: Number(row.sheet_height_mm),
  };
}

function normalizeHardware(row: Hardware): Hardware {
  return { ...row, unit_cost: Number(row.unit_cost) };
}

// ---------------------------------------------------------------------------
// Materiais
// ---------------------------------------------------------------------------

export async function createMaterial(input: MaterialInput): Promise<Material> {
  if (isSupabaseConfigured && supabase) {
    const ownerId = await requireUserId();
    const { data, error } = await supabase
      .from('materials')
      .insert({ ...input, owner_id: ownerId })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return normalizeMaterial(data as Material);
  }
  const own = readLocal();
  const material: Material = { ...input, id: localId('mat-meu'), owner_id: LOCAL_OWNER };
  writeLocal({ ...own, materials: [...own.materials, material] });
  return material;
}

export async function updateMaterial(id: string, input: MaterialInput): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('materials').update(input).eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  const own = readLocal();
  writeLocal({
    ...own,
    materials: own.materials.map((item) => (item.id === id ? { ...item, ...input } : item)),
  });
}

export async function deleteMaterial(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('materials').delete().eq('id', id);
    if (error) {
      // 23503 = chave estrangeira: alguma peça de algum projeto usa este material.
      if (error.code === '23503') {
        throw new Error('Este material é usado em algum projeto e não pode ser apagado.');
      }
      throw new Error(error.message);
    }
    return;
  }
  const own = readLocal();
  writeLocal({ ...own, materials: own.materials.filter((item) => item.id !== id) });
}

// ---------------------------------------------------------------------------
// Ferragens
// ---------------------------------------------------------------------------

export async function createHardware(input: HardwareInput): Promise<Hardware> {
  if (isSupabaseConfigured && supabase) {
    const ownerId = await requireUserId();
    const { data, error } = await supabase
      .from('hardware')
      .insert({ ...input, owner_id: ownerId })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return normalizeHardware(data as Hardware);
  }
  const own = readLocal();
  const hardware: Hardware = { ...input, id: localId('fer-meu'), owner_id: LOCAL_OWNER };
  writeLocal({ ...own, hardware: [...own.hardware, hardware] });
  return hardware;
}

export async function updateHardware(id: string, input: HardwareInput): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('hardware').update(input).eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  const own = readLocal();
  writeLocal({
    ...own,
    hardware: own.hardware.map((item) => (item.id === id ? { ...item, ...input } : item)),
  });
}

export async function deleteHardware(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('hardware').delete().eq('id', id);
    if (error) {
      if (error.code === '23503') {
        throw new Error('Esta ferragem é usada em algum projeto e não pode ser apagada.');
      }
      throw new Error(error.message);
    }
    return;
  }
  const own = readLocal();
  writeLocal({ ...own, hardware: own.hardware.filter((item) => item.id !== id) });
}
