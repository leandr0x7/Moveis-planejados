/**
 * Pergunta ao usuário numa janela do próprio app.
 *
 * Substitui `window.confirm`/`window.prompt`: navegadores embutidos (WhatsApp,
 * Instagram) e abas com diálogos bloqueados respondem "cancelar" sem mostrar nada,
 * e o botão parece quebrado.
 */
export interface AskOptions {
  title: string;
  body?: string;
  /** Texto do botão que confirma: o verbo da ação ("Excluir"). */
  action: string;
  danger?: boolean;
}

const button = 'rounded-md px-4 py-2.5 text-sm font-semibold';

/** Texto digitado (vazio quando não há campo), ou `null` se a pessoa desistiu. */
function open({ title, body, action, danger }: AskOptions, initial?: string): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className =
      'm-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/50';
    dialog.setAttribute('aria-labelledby', 'ask-title');

    const form = document.createElement('form');
    // Responde no próprio clique: o evento `close` só chega quando a tela é redesenhada.
    let answered = false;
    const finish = (value: string | null) => {
      if (answered) return;
      answered = true;
      dialog.close();
      dialog.remove();
      resolve(value);
    };

    const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, className: string, text = '') => {
      const element = document.createElement(tag);
      element.className = className;
      element.textContent = text;
      parent.append(element);
      return element;
    };

    add(form, 'h2', 'break-words text-base font-semibold', title).id = 'ask-title';
    if (body) add(form, 'p', 'mt-2 text-sm text-slate-600', body);

    let input: HTMLInputElement | null = null;
    if (initial !== undefined) {
      input = add(form, 'input', 'mt-3 w-full rounded-md border border-slate-300 px-3 py-2.5 text-base');
      input.value = initial;
      input.required = true;
      input.setAttribute('aria-labelledby', 'ask-title');
    }

    const row = add(form, 'div', 'mt-5 flex justify-end gap-2');
    const cancel = add(row, 'button', `${button} text-slate-700 hover:bg-slate-100`, 'Cancelar');
    cancel.type = 'button';
    cancel.onclick = () => finish(null);
    const confirm = add(
      row,
      'button',
      `${button} text-white ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-slate-900 hover:bg-slate-700'}`,
      action,
    );

    dialog.append(form);
    form.onsubmit = (event) => {
      event.preventDefault();
      finish(input?.value.trim() ?? '');
    };
    // Tecla Esc.
    dialog.onclose = () => finish(null);
    document.body.append(dialog);
    dialog.showModal();
    if (input) input.select();
    else (danger ? cancel : confirm).focus();
  });
}

export const askConfirm = async (options: AskOptions): Promise<boolean> => (await open(options)) !== null;

/** `null` se desistiu ou deixou em branco. */
export const askText = async (options: AskOptions, initial: string): Promise<string | null> =>
  (await open(options, initial)) || null;
