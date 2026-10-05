/**
 * "Meus acabamentos": cores com nome que o marceneiro salva (ex.: "Duratex
 * Branco Diamante") para reaproveitar em outros projetos. Ficam neste
 * aparelho (localStorage); o projeto guarda só o código da cor, então a cor
 * continua certa mesmo em outro aparelho — só o nome é que não vai junto.
 */
export interface MyFinish {
  hex: string;
  name: string;
}

const KEY = 'moveis:meus-acabamentos';

export function loadMyFinishes(): MyFinish[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is MyFinish =>
            typeof item?.hex === 'string' && /^#[0-9a-f]{6}$/i.test(item.hex) && typeof item?.name === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

function write(list: MyFinish[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // Sem armazenamento: vale só nesta sessão.
  }
}

/** Salva (ou renomeia) uma cor. Devolve a lista nova. */
export function saveMyFinish(finish: MyFinish): MyFinish[] {
  const hex = finish.hex.toLowerCase();
  const next = [{ hex, name: finish.name.trim().slice(0, 40) || hex }, ...loadMyFinishes().filter((item) => item.hex.toLowerCase() !== hex)];
  write(next);
  return next;
}

export function removeMyFinish(hex: string): MyFinish[] {
  const next = loadMyFinishes().filter((item) => item.hex.toLowerCase() !== hex.toLowerCase());
  write(next);
  return next;
}
