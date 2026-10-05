/**
 * Cliente Supabase único e compartilhado pela aplicação.
 *
 * As credenciais vêm de variáveis de ambiente do Vite (prefixo `VITE_`),
 * definidas em um arquivo `.env.local` (ver `.env.example`). Nenhuma chave
 * é hardcoded no código-fonte.
 */
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Indica se as credenciais do Supabase foram configuradas. A UI usa essa
 * flag para funcionar em "modo catálogo local" (dados de exemplo em
 * memória) enquanto o backend não está conectado, sem quebrar em tempo de
 * execução.
 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl as string, supabaseAnonKey as string)
  : null;
