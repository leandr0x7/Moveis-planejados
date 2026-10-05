/**
 * Estado com histórico de desfazer/refazer.
 *
 * Guarda uma pilha de snapshots do estado do projeto, cada um com um rótulo
 * legível ("mover Prateleira", "remover Porta"), para que a interface possa
 * dizer exatamente qual ação será desfeita.
 *
 * A resolução do próximo estado acontece DENTRO do reducer, que é puro — isso
 * evita que o modo estrito do React (que executa atualizações duas vezes em
 * desenvolvimento) empilhe entradas duplicadas no histórico.
 */
import { useCallback, useMemo, useReducer } from 'react';

export interface HistoryEntry<T> {
  state: T;
  label: string;
  /**
   * Identifica uma sequência contínua de ajustes do MESMO controle. Enquanto a
   * chave se repete, o histórico substitui a entrada em vez de empilhar — sem
   * isso, arrastar um slider deixaria centenas de passos de desfazer para trás
   * e o Ctrl+Z ficaria inútil.
   */
  coalesceKey?: string;
}

interface HistoryState<T> {
  past: HistoryEntry<T>[];
  present: HistoryEntry<T>;
  future: HistoryEntry<T>[];
}

type Updater<T> = T | ((previous: T) => T);

type HistoryAction<T> =
  | { type: 'commit'; updater: Updater<T>; label: string; limit: number; coalesceKey?: string }
  | { type: 'reset'; updater: Updater<T>; label: string }
  | { type: 'undo' }
  | { type: 'redo' };

function resolve<T>(updater: Updater<T>, previous: T): T {
  return typeof updater === 'function' ? (updater as (value: T) => T)(previous) : updater;
}

function historyReducer<T>(state: HistoryState<T>, action: HistoryAction<T>): HistoryState<T> {
  switch (action.type) {
    case 'commit': {
      const nextState = resolve(action.updater, state.present.state);
      if (nextState === state.present.state) return state;

      const next: HistoryEntry<T> = {
        state: nextState,
        label: action.label,
        coalesceKey: action.coalesceKey,
      };

      // Ajuste contínuo do mesmo controle: troca a entrada atual, mantendo o
      // passado intacto, de forma que desfazer volte ao valor de antes de o
      // usuário começar a mexer.
      if (action.coalesceKey !== undefined && state.present.coalesceKey === action.coalesceKey) {
        return { past: state.past, present: next, future: [] };
      }

      const past = [...state.past, state.present];
      return {
        past: past.length > action.limit ? past.slice(past.length - action.limit) : past,
        present: next,
        future: [],
      };
    }
    case 'reset': {
      return {
        past: [],
        present: { state: resolve(action.updater, state.present.state), label: action.label },
        future: [],
      };
    }
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
      };
    }
    case 'redo': {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return {
        past: [...state.past, state.present],
        present: next,
        future: rest,
      };
    }
    default:
      return state;
  }
}

export interface UseHistoryStateResult<T> {
  state: T;
  /**
   * Registra uma nova versão do estado no histórico. Passando `coalesceKey`,
   * ajustes seguidos do mesmo controle contam como um único passo de desfazer.
   */
  commit: (updater: Updater<T>, label: string, coalesceKey?: string) => void;
  /** Substitui o estado e limpa o histórico (usado ao recomeçar o projeto). */
  reset: (updater: Updater<T>, label: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Rótulo da ação que o desfazer vai reverter. */
  undoLabel: string | null;
  /** Rótulo da ação que o refazer vai reaplicar. */
  redoLabel: string | null;
}

export function useHistoryState<T>(initialState: T, limit = 60): UseHistoryStateResult<T> {
  const [history, dispatch] = useReducer(
    historyReducer as (state: HistoryState<T>, action: HistoryAction<T>) => HistoryState<T>,
    { past: [], present: { state: initialState, label: 'início' }, future: [] },
  );

  const commit = useCallback(
    (updater: Updater<T>, label: string, coalesceKey?: string) =>
      dispatch({ type: 'commit', updater, label, limit, coalesceKey }),
    [limit],
  );

  const reset = useCallback(
    (updater: Updater<T>, label: string) => dispatch({ type: 'reset', updater, label }),
    [],
  );

  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);

  return useMemo(
    () => ({
      state: history.present.state,
      commit,
      reset,
      undo,
      redo,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      undoLabel: history.past.length > 0 ? history.present.label : null,
      redoLabel: history.future.length > 0 ? history.future[0].label : null,
    }),
    [history, commit, reset, undo, redo],
  );
}
