/**
 * Autenticação.
 *
 * Senha é o caminho principal, e link mágico é o alternativo — não por gosto,
 * mas por limite prático: o SMTP embutido do Supabase entrega poucos e-mails
 * por hora no plano free, o que inviabiliza link mágico como acesso do dia a
 * dia de quem usa o sistema toda hora.
 *
 * Quando o Supabase não está configurado, o app roda em modo local (catálogo
 * de exemplo, sem salvar) — e a autenticação simplesmente não é exigida, para
 * que dê para orçar sem depender de backend.
 */
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabaseClient';

export type AuthResult = { ok: true; message: string | null } | { ok: false; message: string };

/** Traduz os erros do Supabase para algo que o usuário entenda. */
function translateAuthError(rawMessage: string): string {
  const message = rawMessage.toLowerCase();
  if (message.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (message.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar (verifique a caixa de entrada).';
  }
  if (message.includes('user already registered')) {
    return 'Já existe uma conta com este e-mail. Use "Entrar".';
  }
  if (message.includes('password should be at least')) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (message.includes('rate limit') || message.includes('too many requests')) {
    return 'Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.';
  }
  if (message.includes('invalid email')) return 'E-mail inválido.';
  if (message.includes('same password') || message.includes('different from the old')) {
    return 'A nova senha precisa ser diferente da atual.';
  }
  return rawMessage;
}

function requireClient() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase não configurado: preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

export async function getSession(): Promise<Session | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthStateChange(handler: (session: Session | null) => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange((_event, session) => handler(session));
  return () => data.subscription.unsubscribe();
}

export async function signInWithPassword(email: string, password: string): Promise<AuthResult> {
  try {
    const client = requireClient();
    const { error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) return { ok: false, message: translateAuthError(error.message) };
    return { ok: true, message: null };
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : 'Falha ao entrar.' };
  }
}

export async function signUpWithPassword(
  email: string,
  password: string,
  businessName = '',
): Promise<AuthResult> {
  try {
    const client = requireClient();
    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      // O nome da marcenaria vai junto no cadastro e pré-preenche o perfil.
      options: { data: { business_name: businessName.trim() } },
    });
    if (error) return { ok: false, message: translateAuthError(error.message) };

    // Com confirmação de e-mail ligada no projeto, a sessão vem vazia e o
    // usuário precisa clicar no link antes de entrar.
    if (!data.session) {
      return { ok: true, message: 'Conta criada. Confirme o e-mail que enviamos para entrar.' };
    }
    return { ok: true, message: null };
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : 'Falha ao criar conta.' };
  }
}

export async function signInWithMagicLink(email: string): Promise<AuthResult> {
  try {
    const client = requireClient();
    const { error } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) return { ok: false, message: translateAuthError(error.message) };
    return { ok: true, message: 'Link de acesso enviado. Confira seu e-mail.' };
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : 'Falha ao enviar o link.' };
  }
}

/** Envia o e-mail de recuperação. O link volta para o app, que pede a nova senha. */
export async function sendPasswordReset(email: string): Promise<AuthResult> {
  try {
    const client = requireClient();
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    if (error) return { ok: false, message: translateAuthError(error.message) };
    // A resposta é a mesma exista a conta ou não: não revela quem é cliente.
    return {
      ok: true,
      message: 'Se este e-mail tem conta, enviamos o link para criar uma nova senha.',
    };
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : 'Falha ao enviar o e-mail.' };
  }
}

/** Define a nova senha do usuário que abriu o link de recuperação. */
export async function updatePassword(password: string): Promise<AuthResult> {
  try {
    const client = requireClient();
    const { error } = await client.auth.updateUser({ password });
    if (error) return { ok: false, message: translateAuthError(error.message) };
    return { ok: true, message: 'Senha alterada.' };
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : 'Falha ao alterar a senha.' };
  }
}

/** Avisa quando o usuário chega pelo link de recuperação de senha. */
export function onPasswordRecovery(handler: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') handler();
  });
  return () => data.subscription.unsubscribe();
}

export async function signOut(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.auth.signOut();
}

export function describeUser(user: User | null): string {
  if (!user) return 'visitante';
  return user.email ?? user.id.slice(0, 8);
}
