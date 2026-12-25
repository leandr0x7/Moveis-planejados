/**
 * Perfil da marcenaria: nome, telefone e cidade que assinam a proposta.
 *
 * Fica no Supabase (`profiles`) quando ele está configurado e no
 * `localStorage` quando não está. Nada aqui é sigiloso — é justamente o que o
 * cliente vai ver —, mas o perfil só é enviado ao cliente dentro do snapshot
 * publicado, nunca por uma consulta pública.
 */
import { isSupabaseConfigured, supabase } from './supabaseClient';
import type { BusinessInfo } from './report';

const LOCAL_STORAGE_KEY = 'moveis:perfil';

export const EMPTY_BUSINESS: BusinessInfo = { name: '', phone: '', city: '' };

function readLocal(): BusinessInfo {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return EMPTY_BUSINESS;
    return { ...EMPTY_BUSINESS, ...(JSON.parse(raw) as Partial<BusinessInfo>) };
  } catch {
    return EMPTY_BUSINESS;
  }
}

function writeLocal(value: BusinessInfo) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Sem armazenamento disponível: o perfil vale só para esta sessão.
  }
}

export async function loadBusinessProfile(): Promise<BusinessInfo> {
  if (isSupabaseConfigured && supabase) {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return readLocal();
    const { data, error } = await supabase
      .from('profiles')
      .select('business_name, phone, city')
      .eq('user_id', auth.user.id)
      .maybeSingle();
    if (error || !data) {
      // Primeiro acesso: usa o nome informado no cadastro, se houver.
      const local = readLocal();
      const signupName = auth.user.user_metadata?.business_name;
      if (!local.name && typeof signupName === 'string' && signupName.trim() !== '') {
        return { ...local, name: signupName.trim() };
      }
      return local;
    }
    return {
      name: (data.business_name as string) ?? '',
      phone: (data.phone as string) ?? '',
      city: (data.city as string) ?? '',
    };
  }
  return readLocal();
}

export async function saveBusinessProfile(profile: BusinessInfo): Promise<void> {
  const clean: BusinessInfo = {
    name: profile.name.trim(),
    phone: profile.phone.trim(),
    city: profile.city.trim(),
  };
  // Guarda uma cópia local também: se a tabela ainda não existir no banco (a
  // migração fase4.sql não foi rodada), o nome não se perde.
  writeLocal(clean);

  if (isSupabaseConfigured && supabase) {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw new Error('Sessão expirada. Entre novamente.');
    const { error } = await supabase.from('profiles').upsert({
      user_id: auth.user.id,
      business_name: clean.name,
      phone: clean.phone,
      city: clean.city,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  }
}

/** `null` quando nada foi preenchido: a proposta não mostra bloco vazio. */
export function asBusinessInfo(profile: BusinessInfo): BusinessInfo | null {
  return profile.name || profile.phone || profile.city ? profile : null;
}

// ---------------------------------------------------------------------------
// Portfólio público (/portfolio/:slug) — fase7.sql
// ---------------------------------------------------------------------------

export const SLUG_PATTERN = /^[a-z0-9-]{3,40}$/;

/** Enquanto digita: mantém o hífen do fim, senão "casa-" perde o hífen antes da próxima letra. */
export function slugifyTyping(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 40);
}

/** "Marcenaria do João" → "marcenaria-do-joao". */
export function slugify(text: string): string {
  return slugifyTyping(text).replace(/-+$/, '');
}

export async function loadPortfolioSlug(): Promise<string> {
  if (!isSupabaseConfigured || !supabase) return '';
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return '';
  const { data } = await supabase.from('profiles').select('slug').eq('user_id', auth.user.id).maybeSingle();
  return (data as { slug?: string | null } | null)?.slug ?? '';
}

export async function savePortfolioSlug(slug: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) throw new Error('Disponível só com a conta conectada.');
  const clean = slugify(slug);
  if (clean !== '' && !SLUG_PATTERN.test(clean)) {
    throw new Error('Use de 3 a 40 letras minúsculas, números ou hífen.');
  }
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Sessão expirada. Entre novamente.');
  const { error } = await supabase
    .from('profiles')
    .upsert({ user_id: auth.user.id, slug: clean === '' ? null : clean, updated_at: new Date().toISOString() });
  if (error) {
    throw new Error(
      /duplicate|unique/i.test(error.message)
        ? 'Esse endereço já está em uso. Escolha outro.'
        : /column|schema cache/i.test(error.message)
          ? 'O portfólio ainda não foi ativado no banco (rode supabase/fase7.sql).'
          : error.message,
    );
  }
}

export interface PortfolioData {
  business: { name: string; phone: string; city: string };
  items: { title: string; furniture: string; image: string | null }[];
}

/** Leitura pública do portfólio (sem login). `null` quando o endereço não existe. */
export async function fetchPortfolio(slug: string): Promise<PortfolioData | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.rpc('get_portfolio', { p_slug: slug });
  if (error) throw new Error(error.message);
  return (data as PortfolioData | null) ?? null;
}
