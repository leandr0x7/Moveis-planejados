/**
 * Tela de entrada: entrar, criar conta, recuperar a senha.
 *
 * Com Supabase configurado o login libera salvar/publicar. Quem só quer
 * desenhar e ver o 3D pode continuar sem conta — o modo convidado fica
 * na sessão do navegador e não pede login de novo até limpar o storage.
 *
 * A recuperação de senha é um fluxo de duas telas: "Esqueci a senha" envia o
 * e-mail; o link do e-mail traz o usuário de volta já logado de forma
 * temporária, e a tela "Nova senha" (que tem prioridade sobre o app) troca a
 * senha antes de deixá-lo seguir.
 */
import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  onPasswordRecovery,
  sendPasswordReset,
  signInWithMagicLink,
  signInWithPassword,
  signUpWithPassword,
  updatePassword,
} from '../lib/auth';
import { useSession } from '../hooks/useSession';

type Mode = 'entrar' | 'criar' | 'esqueci' | 'nova-senha';

const GUEST_KEY = 'oficina-guest-mode';
const MIN_PASSWORD_LENGTH = 8;

interface AuthGateProps {
  children: ReactNode;
}

const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-200';
const labelClass = 'mb-1 block text-xs font-medium text-slate-600';

const TITLES: Record<Mode, { title: string; subtitle: string }> = {
  entrar: {
    title: 'Entrar',
    subtitle: 'Acesse seus projetos, preços e propostas.',
  },
  criar: {
    title: 'Criar conta',
    subtitle: 'Guarde os projetos e envie propostas com o seu nome ou o da sua marcenaria.',
  },
  esqueci: {
    title: 'Recuperar senha',
    subtitle: 'Enviamos um link para você criar uma nova senha.',
  },
  'nova-senha': {
    title: 'Nova senha',
    subtitle: 'Escolha a senha que vai usar daqui para frente.',
  },
};

export function AuthGate({ children }: AuthGateProps) {
  const { session, loading, authRequired } = useSession();
  const [guest, setGuest] = useState(() => {
    try {
      return sessionStorage.getItem(GUEST_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mode, setMode] = useState<Mode>('entrar');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);

  useEffect(
    () =>
      onPasswordRecovery(() => {
        setRecovering(true);
        setMode('nova-senha');
      }),
    [],
  );

  // A tela de nova senha vem antes de tudo: o link de recuperação abre uma
  // sessão, e sem isso o usuário cairia no app sem trocar a senha.
  const showApp = !authRequired || Boolean(session) || guest;
  if (showApp && !(authRequired && recovering)) return <>{children}</>;

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-slate-500">
        Abrindo…
      </div>
    );
  }

  function goTo(next: Mode) {
    setMode(next);
    setError(null);
    setInfo(null);
    setPassword('');
    setConfirm('');
  }

  function continueAsGuest() {
    try {
      sessionStorage.setItem(GUEST_KEY, '1');
    } catch {
      /* ignore */
    }
    setGuest(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setInfo(null);

    if ((mode === 'criar' || mode === 'nova-senha') && password.length < MIN_PASSWORD_LENGTH) {
      setError(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if ((mode === 'criar' || mode === 'nova-senha') && password !== confirm) {
      setError('As senhas não são iguais.');
      return;
    }

    setBusy(true);
    let result;
    if (mode === 'entrar') result = await signInWithPassword(email, password);
    else if (mode === 'criar') result = await signUpWithPassword(email, password, businessName);
    else if (mode === 'esqueci') result = await sendPasswordReset(email);
    else result = await updatePassword(password);
    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (mode === 'nova-senha') {
      // Senha trocada: libera o app com a sessão que o link abriu.
      setRecovering(false);
      setMode('entrar');
      return;
    }
    if (result.message) setInfo(result.message);
  }

  async function handleMagicLink() {
    if (email.trim() === '') {
      setError('Informe o e-mail para receber o link.');
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    const result = await signInWithMagicLink(email);
    setBusy(false);
    if (result.ok) setInfo(result.message);
    else setError(result.message);
  }

  const { title, subtitle } = TITLES[mode];
  const needsEmail = mode !== 'nova-senha';
  const needsPassword = mode !== 'esqueci';
  const needsConfirm = mode === 'criar' || mode === 'nova-senha';
  const submitLabel =
    mode === 'entrar'
      ? 'Entrar'
      : mode === 'criar'
        ? 'Criar conta'
        : mode === 'esqueci'
          ? 'Enviar link'
          : 'Salvar nova senha';

  return (
    <div className="relative flex min-h-screen items-center justify-center gap-16 bg-slate-900 bg-[url(/referencias/closet_aberto.jpg)] bg-cover bg-center px-5 py-10">
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/60 to-slate-950/40" />
      <div className="relative hidden max-w-md text-white lg:block">
        <p className="text-sm font-semibold uppercase tracking-widest text-amber-300">Para marceneiros</p>
        <h2 className="mt-3 text-4xl font-bold leading-tight">Do projeto à proposta, sem papel e sem planilha.</h2>
        <p className="mt-4 text-lg text-slate-200">
          Monte o móvel em 3D, calcule o preço de cada peça e mande uma proposta bonita para o cliente aprovar pelo celular.
        </p>
      </div>
      <div className="relative w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-sm font-bold text-slate-900">
            MP
          </div>
          <p className="text-lg font-semibold text-white">Móveis Planejados</p>
        </div>

        <div className="rounded-2xl border border-white/20 bg-white p-7 shadow-2xl">
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'criar' ? (
              <div>
                <label htmlFor="auth-business" className={labelClass}>
                  Seu nome ou da sua marcenaria
                </label>
                <input
                  id="auth-business"
                  autoComplete="organization"
                  value={businessName}
                  onChange={(event) => setBusinessName(event.target.value)}
                  placeholder="Ex.: João Silva ou Marcenaria Silva"
                  className={inputClass}
                />
              </div>
            ) : null}

            {needsEmail ? (
              <div>
                <label htmlFor="auth-email" className={labelClass}>
                  E-mail
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={inputClass}
                />
              </div>
            ) : null}

            {needsPassword ? (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="auth-password" className="text-xs font-medium text-slate-600">
                    {mode === 'nova-senha' ? 'Nova senha' : 'Senha'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    {showPassword ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'entrar' ? 1 : MIN_PASSWORD_LENGTH}
                  autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={inputClass}
                />
                {needsConfirm ? (
                  <p className="mt-1 text-xs text-slate-400">Pelo menos {MIN_PASSWORD_LENGTH} caracteres.</p>
                ) : null}
              </div>
            ) : null}

            {needsConfirm ? (
              <div>
                <label htmlFor="auth-confirm" className={labelClass}>
                  Repita a senha
                </label>
                <input
                  id="auth-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  className={inputClass}
                />
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            ) : null}
            {info ? (
              <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {info}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
            >
              {busy ? 'Aguarde…' : submitLabel}
            </button>
          </form>

          {mode === 'entrar' ? (
            <div className="mt-4 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => goTo('esqueci')}
                className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
              >
                Esqueci a senha
              </button>
              <button
                type="button"
                onClick={handleMagicLink}
                disabled={busy}
                className="font-medium text-slate-600 hover:text-slate-900 hover:underline disabled:opacity-50"
              >
                Entrar com link no e-mail
              </button>
            </div>
          ) : null}

          {mode === 'entrar' || mode === 'criar' ? (
            <p className="mt-6 text-center text-sm text-slate-600">
              {mode === 'entrar' ? 'Ainda não tem conta? ' : 'Já tem conta? '}
              <button
                type="button"
                onClick={() => goTo(mode === 'entrar' ? 'criar' : 'entrar')}
                className="font-semibold text-slate-900 hover:underline"
              >
                {mode === 'entrar' ? 'Criar agora' : 'Entrar'}
              </button>
            </p>
          ) : null}

          {mode === 'esqueci' ? (
            <button
              type="button"
              onClick={() => goTo('entrar')}
              className="mt-5 w-full text-center text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              ← Voltar para entrar
            </button>
          ) : null}
        </div>

        {mode === 'entrar' || mode === 'criar' ? (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={continueAsGuest}
              className="text-sm font-medium text-white hover:underline"
            >
              Continuar sem conta
            </button>
            <p className="mt-1 text-xs text-slate-300">
              Sem conta você monta, orça e baixa o PDF. Salvar e publicar o link pedem login.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default AuthGate;
