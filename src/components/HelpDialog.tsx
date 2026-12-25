/**
 * Ajuda dentro do sistema: um botão "? Ajuda" em cada área abre este guia,
 * já na página daquela área. Texto simples, passo a passo, para quem nunca
 * usou o sistema. O conteúdo é só dado (`TOPICS`): para ensinar algo novo,
 * basta editar a lista.
 */
import { useEffect, useState } from 'react';

export type HelpTopicId = 'inicio' | 'modelo' | 'montar' | 'precos' | 'ambiente' | 'proposta' | 'dados';

interface HelpTopic {
  id: HelpTopicId;
  title: string;
  intro: string;
  steps: string[];
  tips?: string[];
  /** Vídeo curto da área, gerado em `tutoriais/` (Remotion). */
  video?: string;
}

const TOPICS: HelpTopic[] = [
  {
    id: 'inicio',
    title: 'Começando',
    intro: 'O caminho é sempre o mesmo: escolher o móvel, ajustar as peças, colocar preços, mostrar no ambiente e enviar a proposta.',
    steps: [
      'Clique em "Novo projeto" e escolha o modelo do móvel (armário, cozinha, rack, banheiro…).',
      'Na tela de montagem, ajuste medidas, cores e peças. O 3D atualiza na hora.',
      'Na aba Preços, coloque o valor de cada peça ou deixe o sistema calcular pela margem.',
      'Na aba Ambiente, coloque o móvel numa sala pronta ou na foto do seu cliente.',
      'Na aba Proposta, gere o PDF ou o link de apresentação para o cliente.',
    ],
    tips: [
      'Seus projetos ficam salvos na tela inicial: clique num deles para continuar de onde parou.',
      'Errou? Use ↶ Desfazer e ↷ Refazer no topo da tela de montagem.',
      'Em "Meus dados" você coloca seu nome (ou o da marcenaria), telefone e cidade, que saem na proposta.',
      'Na tela inicial: "Clientes" guarda contato e histórico; o funil (Rascunho, Enviado, Negociando, Fechado, Perdido) mostra quanto dinheiro está em cada etapa; "Agenda" marca visita, medição, corte, montagem e entrega; "Financeiro" mostra o lucro real de cada obra (recebido menos custos).',
    ],
  },
  {
    id: 'modelo',
    title: 'Escolher o modelo',
    intro: 'Cada modelo já vem com as peças e as medidas certas dos vãos. Você só ajusta.',
    steps: [
      'Escolha o grupo (guarda-roupa, cozinha, sala, quarto, banheiro, escritório) e depois o modelo. Cada um tem foto de referência e uma aba 3D.',
      'Tem um desenho ou foto? Clique em "Enviar imagem": a IA escolhe o modelo mais parecido, estima as medidas e sugere as cores. Você confere e ajusta.',
      'Digite o nome do projeto, por exemplo "Guarda-roupa da Maria".',
      'Informe largura, altura e profundidade do local. As peças são calculadas sozinhas.',
      'Escolha o material da estrutura e o acabamento: cores prontas, esquemas de cor ou qualquer cor pelo círculo colorido.',
      'Clique em "Criar projeto".',
    ],
    tips: ['"Começar vazio" abre um projeto sem peças: você adiciona cada uma manualmente.', 'Tudo pode ser mudado depois, inclusive o acabamento.'],
  },
  {
    id: 'montar',
    title: 'Montar as peças',
    intro: 'Aqui você vê e edita cada peça do móvel, em 3D, 2D montado ou lista de peças.',
    video: '/tutoriais/montar.mp4',
    steps: [
      'À esquerda ficam as peças. Clique numa peça para selecioná-la: ela acende no desenho e o formulário de edição aparece.',
      'Mude nome, medidas, quantidade e material da peça selecionada. Para trocar por outra, edite a peça (ex.: mude a medida ou o tipo) ou remova-a com a lixeira e adicione outra.',
      '"Adicionar peça" INCLUI uma peça nova — a que já existe continua lá. Não substitui nada.',
      'Use "Girar 90°" para trocar largura e altura da peça, duplicar para repetir e Remover para tirar.',
      'No painel "Acabamento": esquema de cores, cor do corpo, das portas, do puxador, base e LED.',
      'No 3D, arraste para girar o móvel, ou use os botões Frente, 3/4, Lado, Costas e 30°. Botão direito move a vista e o scroll aproxima. "Abrir" mostra portas e gavetas abrindo.',
      'Projeto com vários móveis (uma cozinha, um quarto)? Clique em "+ Módulo", escolha o móvel e, se quiser preencher um vão, digite o vão total: o sistema calcula quantos módulos iguais cabem. Troque de módulo pelos botões no topo.',
      'Aba "Corte": mostra como as peças se encaixam nas chapas, a fita de borda e baixa o plano de corte (PDF), as etiquetas das peças, a lista em CSV e o arquivo DXF para CNC.',
      'Closet, estante ou guarda-roupa de parede a parede? Use "+ Closet sob medida": descreva as colunas e o que tem em cada uma (nicho, cabide, gavetas, porta) e o sistema desenha, gera cada peça (inclusive as caixas das gavetas) e calcula as chapas. Se tiver um desenho do cliente, envie: a IA lê a estrutura e você só confere. "Editar grade" refaz tudo mantendo os valores que você já digitou.',
      'Já tem a lista de peças em planilha? Em "Importar lista de peças (CSV)" use as colunas Peça;Comprimento;Largura;Quantidade.',
      '"Baixar 3D (GLB)" exporta o móvel em 3D para Blender, SketchUp e aplicativos de realidade aumentada.',
    ],
    tips: [
      'Na aba "Montado 2D" dá para arrastar uma peça com o mouse para acertar a posição; há um botão para voltar ao automático.',
      'Se mudar as medidas do módulo, as peças automáticas se reajustam.',
    ],
  },
  {
    id: 'precos',
    title: 'Definir os preços',
    intro: 'O cliente vê o valor de cada peça que você definir. O custo e a margem ficam só com você.',
    video: '/tutoriais/precos.mp4',
    steps: [
      'Cada peça mostra o custo do material. Digite o preço de venda no campo da peça, ou deixe em branco para o sistema somar a margem.',
      'Ajuste a margem de lucro geral e o desconto, se quiser.',
      'Adicione extras (frete, instalação, mão de obra) com o botão de extras.',
      'Em Ferragens, o sistema sugere dobradiças, corrediças, puxadores, suportes e fita de borda pelo seu projeto. Elas já entram no total e acompanham as peças. Se você mudar a lista à mão, use "Recalcular pelas peças" quando alterar o móvel.',
      'Confira o total no rodapé antes de seguir para o ambiente.',
    ],
    tips: [
      'Cadastre seus próprios materiais e ferragens em Configurações para os preços refletirem sua realidade.',
      'Desmarque "mostrar preço por item" na proposta se prefere mostrar só o total.',
    ],
  },
  {
    id: 'ambiente',
    title: 'Mostrar no ambiente',
    intro: 'Coloque o móvel pronto num cômodo para o cliente se enxergar com ele em casa.',
    video: '/tutoriais/ambiente.mp4',
    steps: [
      '"Cenário 3D": escolha sala, cozinha, quarto, escritório ou banheiro. O cômodo já vem montado.',
      'Arraste o seu móvel e os objetos pelo chão. Em "Adicionar objeto" há mais de 70 itens separados por categoria (sala, cozinha, quarto, banheiro…).',
      'Selecione um objeto para girar, apagar ou trocar de lugar. Mude cor da parede, piso e tamanho do cômodo.',
      '"Foto do cliente": envie a foto do local e ajuste câmera, distância, lateral e luz até o móvel encaixar.',
      'Na foto, use "Giro" e os botões (frente, 45°, lado, costas) para virar o móvel no ângulo certo.',
      '"Imagem realista com IA": gera uma foto de catálogo do móvel naquele ambiente.',
    ],
    tips: [
      'Em "Ângulo do slide" você fixa o enquadramento que vai aparecer na apresentação.',
      'A IA melhora a imagem, mas pode alterar pequenos detalhes: confira antes de enviar.',
    ],
  },
  {
    id: 'proposta',
    title: 'Enviar a proposta',
    intro: 'Junta tudo numa apresentação profissional para o cliente.',
    video: '/tutoriais/proposta.mp4',
    steps: [
      'Confira se seu nome (ou da marcenaria), telefone e cidade estão preenchidos em "Meus dados".',
      'Escreva o texto de abertura ou use a IA para sugerir um.',
      'Veja a prévia da apresentação: capa, o móvel, ambientes, peças com valores e total.',
      'Em "Condições comerciais", coloque prazo de produção e montagem, entrada e parcelas, validade e o que está incluso ou não. Elas saem na proposta e o PDF ganha um campo de aceite para assinar.',
      'Baixe o PDF ou publique o link para enviar por WhatsApp.',
      'No link, o cliente pode APROVAR a proposta ou PEDIR AJUSTE. A resposta aparece em "Respostas do cliente" e o projeto muda de etapa no funil sozinho.',
      'Marque "Mostrar no meu portfólio" para o trabalho (sem preço) aparecer na sua página pública. O endereço dela é definido em Meus dados.',
    ],
    tips: ['Existe o relatório interno (com custos e margem) e o do cliente (só preços de venda). Nunca envie o interno.'],
  },
  {
    id: 'dados',
    title: 'Meus dados e materiais',
    intro: 'Configure uma vez e vale para todos os projetos.',
    steps: [
      '"Meus dados": seu nome ou da sua marcenaria, telefone e cidade. Autônomo pode usar o próprio nome.',
      '"Materiais": cadastre chapas (MDF, MDP…) com espessura e preço da chapa. É daí que sai o custo.',
      '"Ferragens": dobradiças, corrediças, puxadores e o preço de cada uma.',
    ],
    tips: ['Só você vê seus materiais e preços.'],
  },
];

interface HelpDialogProps {
  topic: HelpTopicId;
  onClose: () => void;
}

export function HelpDialog({ topic, onClose }: HelpDialogProps) {
  const [current, setCurrent] = useState<HelpTopicId>(topic);
  const active = TOPICS.find((item) => item.id === current) ?? TOPICS[0];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center !whitespace-normal bg-slate-900/50 p-4 max-sm:p-0" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ajuda"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl max-sm:h-full max-sm:max-h-none max-sm:rounded-none"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-base font-semibold text-slate-900">Ajuda e tutoriais</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
            aria-label="Fechar ajuda"
          >
            ✕
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 p-2 sm:w-52 sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r">
            {TOPICS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCurrent(item.id)}
                aria-current={item.id === current}
                className={`whitespace-nowrap rounded-md px-3 py-2 text-left text-sm font-medium ${
                  item.id === current ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.title}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <h3 className="text-lg font-bold text-slate-900">{active.title}</h3>
            <p className="mt-1 text-sm text-slate-600">{active.intro}</p>
            {active.video ? (
              <video
                key={active.video}
                src={active.video}
                controls
                preload="metadata"
                className="mt-4 w-full rounded-lg bg-slate-900"
              />
            ) : null}
            <ol className="mt-4 space-y-2.5">
              {active.steps.map((step, index) => (
                <li key={step} className="flex gap-3 text-sm text-slate-700">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                    {index + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            {active.tips?.length ? (
              <div className="mt-5 rounded-lg bg-amber-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Dicas</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-amber-900">
                  {active.tips.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Botão "? Ajuda" que abre o guia já na página da área atual. */
export function HelpButton({ topic, className = '' }: { topic: HelpTopicId; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Como funciona esta tela"
        className={`rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 ${className}`}
      >
        ? Ajuda
      </button>
      {open ? <HelpDialog key={topic} topic={topic} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
