// Roteiro do tutorial "Definir os preços". Formato: ver roteiros/montar.mjs.
// Extras de cena: `digitar` escreve no alvo depois do clique; `limpar` apaga o valor antes.
import { inicio as inicioMontar } from './montar.mjs';

export const titulo = 'Definir os preços';
export const subtitulo = 'Custo, margem e preço de venda de cada peça';
export const proximo = 'Mostrar no ambiente';

export const inicio = [...inicioMontar, { clicar: 'texto:Definir preços', esperar: 2500 }];

export const cenas = [
  {
    fala: 'Na aba Preços, cada peça já vem com um valor: o custo do material mais a sua margem de lucro.',
    alvo: 'texto:Peças',
  },
  {
    fala: 'Quer cobrar outro valor? Digite o preço no campo da peça. Deixando em branco, o sistema calcula sozinho.',
    alvo: 'input[placeholder="221,63"]',
    clicar: true,
    digitar: '280',
    esperar: 1200,
  },
  {
    fala: 'Em Só você vê ficam o custo de fabricação e o seu lucro. Mude a margem e as peças em branco se ajustam.',
    alvo: 'input[value="30"]',
    clicar: true,
    limpar: true,
    digitar: '40',
    esperar: 1200,
  },
  {
    fala: 'O valor para o cliente atualiza na hora, aqui em cima.',
    alvo: 'texto:Soma de todos os itens ao lado.',
  },
  {
    fala: 'Em Ferragens, o sistema sugere dobradiças, corrediças e puxadores pelo seu projeto. Confira e clique em Aplicar ao orçamento.',
    alvo: 'texto:Aplicar ao orçamento',
    clicar: true,
    esperar: 1500,
  },
  {
    fala: 'Montagem, frete ou instalação entram em Serviços e extras: escreva o nome, o valor e clique em Adicionar.',
    preparar: [
      { digitar: ['input[placeholder="Ex.: Montagem e instalação"]', 'Montagem e instalação'] },
      { digitar: ['input[placeholder="R$"]', '350'] },
    ],
    alvo: 'texto:Adicionar@2',
    clicar: true,
    esperar: 1200,
  },
  {
    fala: 'E aqui você escolhe se o cliente vê o valor de cada peça ou só o total.',
    alvo: 'texto:Mostrar o valor de cada peça ao cliente',
  },
  {
    fala: 'Preços definidos. Agora é mostrar o móvel no ambiente do cliente.',
    alvo: 'texto:3 Ambiente',
  },
];
