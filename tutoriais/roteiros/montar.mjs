// Roteiro do tutorial "Montar as peças".
// Cada cena: o que a voz fala, onde o cursor aponta (alvo) e o que acontece antes.
// Alvo/clique aceitam texto visível ("texto:...") ou seletor CSS.
// `preparar` roda antes da captura (sem aparecer no vídeo); `clicar: true` mostra o
// clique no alvo e captura a tela depois dele; `arrastar` grava uma sequência de quadros.

export const titulo = 'Montar as peças';
export const subtitulo = 'Edite cada peça do móvel em 3D, 2D e lista';
export const proximo = 'Definir os preços';

export const inicio = [
  { clicar: 'texto:Continuar sem conta', esperar: 600 },
  { clicar: 'texto:Novo projeto', esperar: 1200 },
  { clicar: 'texto:Guarda-roupa 3 portas', esperar: 500 },
  { digitar: ['input[placeholder^="Ex.: Guarda-roupa"]', 'Guarda-roupa da Maria'] },
  { clicar: 'texto:Criar projeto', esperar: 6000 },
];

export const cenas = [
  {
    fala: 'Esta é a tela de montagem. À esquerda ficam todas as peças do móvel, com medida, material e preço.',
    alvo: 'texto:Peças (7)',
  },
  {
    fala: 'Clique numa peça para selecionar. Ela acende no desenho e abre o formulário para mudar nome, medidas, quantidade e material.',
    alvo: 'texto:Lateral',
    clicar: true,
    esperar: 1500,
  },
  {
    fala: 'O botão Nova peça adiciona uma peça a mais. A que já existe continua lá, nada é substituído.',
    alvo: 'texto:+ Nova peça',
  },
  {
    fala: 'Em Acabamento e detalhes você troca a cor do corpo, das portas, o puxador, a base e o LED.',
    alvo: 'texto:Acabamento e detalhes',
    clicar: true,
    esperar: 800,
  },
  {
    fala: 'Escolha um esquema pronto, ou qualquer cor. O 3D atualiza na hora.',
    alvo: 'texto:Natural',
    clicar: true,
    esperar: 2500,
  },
  {
    fala: 'No 3D, arraste com o mouse para girar o móvel e ver de todos os lados.',
    alvo: 'canvas',
    arrastar: { de: [0.55, 0.5], ate: [0.61, 0.5], quadros: 30 },
  },
  {
    fala: 'Na aba Montado 2D você vê a frente do móvel com as medidas.',
    alvo: 'texto:Montado 2D',
    clicar: true,
    esperar: 1500,
  },
  {
    fala: 'E na aba Corte, o sistema encaixa as peças nas chapas e baixa o plano de corte e o arquivo para CNC.',
    alvo: 'texto:Corte',
    clicar: true,
    esperar: 2500,
  },
  {
    fala: 'Pronto. Com o móvel montado, é só ir para os preços.',
    alvo: 'texto:Definir preços',
  },
];
