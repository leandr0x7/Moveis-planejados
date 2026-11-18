// Roteiro do tutorial "Enviar a proposta". Formato: ver roteiros/montar.mjs.
// Publicar e gerar texto com IA pedem login: essas cenas só apontam o botão.
import { inicio as inicioMontar } from './montar.mjs';

export const titulo = 'Enviar a proposta';
export const subtitulo = 'Apresentação profissional em PDF ou link';
export const proximo = 'Meus dados e materiais';

export const inicio = [...inicioMontar, { clicar: 'texto:4 Proposta', esperar: 4000 }];

export const cenas = [
  {
    fala: 'Na aba Proposta o sistema junta tudo numa apresentação: o móvel, as medidas, as peças e os valores.',
    alvo: 'texto:Peças do seu móvel',
  },
  {
    fala: 'Comece pelo nome do cliente. Ele aparece na capa da proposta.',
    alvo: 'input[placeholder="nome do cliente"]',
    clicar: true,
    digitar: 'Maria Souza',
    esperar: 800,
  },
  {
    fala: 'A versão Interno é só para a oficina, com custos, chapas e lista de corte. A versão Cliente não mostra o seu custo nem o lucro.',
    alvo: 'texto:Interno (oficina)',
    clicar: true,
    esperar: 1500,
  },
  {
    fala: 'No Texto de abertura, escreva uma mensagem para o cliente, ou clique em Escrever com IA para receber uma sugestão.',
    preparar: [{ clicar: 'texto:Cliente@2', esperar: 1000 }],
    alvo: 'texto:Escrever com IA',
  },
  {
    fala: 'Em Condições comerciais, coloque o prazo de entrega, a montagem, a entrada, as parcelas e a validade.',
    alvo: 'input[placeholder="Ex.: 30"]',
    clicar: true,
    digitar: '25',
    esperar: 800,
  },
  {
    fala: 'Deixe marcado o campo de aceite: o PDF sai com espaço para o cliente assinar e datar.',
    alvo: 'texto:Campo de aceite (assinatura e data) no PDF',
  },
  {
    fala: 'Clique em Baixar PDF para imprimir ou mandar o arquivo.',
    alvo: 'texto:Baixar PDF',
  },
  {
    fala: 'Ou publique o link e mande pelo WhatsApp. Pelo link, o cliente aprova ou pede ajuste, e o projeto muda de etapa sozinho.',
    alvo: 'texto:Publicar link para o cliente',
  },
  {
    fala: 'Proposta enviada. Agora é só esperar o sim do cliente.',
    alvo: 'texto:4 Proposta',
  },
];
