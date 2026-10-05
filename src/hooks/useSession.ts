/**
 * Sessão do usuário, observada em tempo real.
 *
 * `loading` existe para a UI não piscar a tela de login antes de o Supabase
 * responder se já havia uma sessão guardada no navegador.
 */
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSession, onAuthStateChange } from '../lib/auth';
import { isSupabaseConfigured } from '../lib/supabaseClient';

export interface SessionState {
  session: Session | null;
  loading: boolean;
  /** Sem backend configurado, o app funciona sem login (modo local). */
  authRequired: boolean;
}

export function useSession(): SessionState {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;

    let cancelled = false;

    getSession().then((current) => {
      if (cancelled) return;
      setSession(current);
      setLoading(false);
    });

    const unsubscribe = onAuthStateChange((current) => {
      if (cancelled) return;
      setSession(current);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return { session, loading, authRequired: isSupabaseConfigured };
}
