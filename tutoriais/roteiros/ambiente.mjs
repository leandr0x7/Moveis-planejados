// Roteiro do tutorial "Mostrar no ambiente". Formato: ver roteiros/montar.mjs e precos.mjs.
// `aguardar` (no início) espera o texto aparecer: o editor de ambientes carrega devagar.
import { inicio as inicioMontar } from './montar.mjs';

export const titulo = 'Mostrar no ambiente';
export const subtitulo = 'O cliente vê o móvel na casa dele';
export const proximo = 'Enviar a proposta';

export const inicio = [...inicioMontar, { clicar: 'texto:3 Ambiente', aguardar: 'Cenário 3D pronto', esperar: 1000 }];

export const cenas = [
  {
    fala: 'Na aba Ambiente você coloca o móvel num cômodo, para o cliente se imaginar com ele em casa. Clique em Cenário 3D pronto.',
    alvo: 'texto:+ Cenário 3D pronto',
    clicar: true,
    esperar: 800,
  },
  {
    fala: 'Escolha o cômodo: sala, cozinha, quarto, escritório ou banheiro. Ele já vem montado, com o seu móvel dentro.',
    alvo: 'texto:Quarto',
    clicar: true,
    esperar: 7000,
  },
  {
    fala: 'Arraste o móvel pelo chão até o lugar certo.',
    alvo: 'canvas',
    arrastar: { de: [0.48, 0.3], ate: [0.37, 0.3], quadros: 30 },
  },
  {
    fala: 'Em Adicionar objeto há mais de setenta itens, separados por cômodo. Clique e ele entra na cena.',
    alvo: 'texto:Cômoda +',
    clicar: true,
    esperar: 2500,
  },
  {
    fala: 'Selecione um objeto para mover, girar ou apagar. Aqui, a cômoda vai para o canto do quarto.',
    alvo: 'canvas',
    arrastar: { de: [0.52, 0.6], ate: [0.8, 0.78], quadros: 30 },
  },
  {
    fala: 'Troque a cor da parede e o piso, e ajuste o tamanho do cômodo para ficar igual ao do cliente.',
    alvo: 'button[aria-label="Cor #c9d5c6"]',
    clicar: true,
    esperar: 2000,
  },
  {
    fala: 'Prefere a casa real do cliente? Em Foto do cliente, envie a foto do local e encaixe o móvel nela.',
    alvo: 'texto:+ Foto do cliente',
  },
  {
    fala: 'E com a Imagem realista, a inteligência artificial gera uma foto de catálogo do móvel naquele ambiente.',
    alvo: 'texto:Gerar imagem realista',
  },
  {
    fala: 'Ambiente pronto. Agora é só montar a proposta para o cliente.',
    alvo: 'texto:4 Proposta',
  },
];
