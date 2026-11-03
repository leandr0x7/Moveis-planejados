# Roteiro de Portfólio — Sistema de Móveis Planejados

> Como usar: cada bloco tem **[MÍDIA]** (o que mostrar: print ou vídeo) à esquerda e **[TEXTO]** (legenda/explicação) à direita. Na página do portfólio, coloque a mídia de um lado e o texto do outro, na ordem abaixo.
> App no ar: https://moveis-planejados-ashen.vercel.app · Código: github.com/leandr0x7/Moveis-planejados

---

## 0. Capa

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** tela inicial do app com um móvel 3D montado (guarda-roupa ou cozinha) em destaque. | **Sistema de Móveis Planejados** — do desenho ao orçamento em minutos.<br>Aplicação web para marceneiros e projetistas autônomos montarem móveis peça por peça, ver em 2D/3D, orçar com os próprios preços e apresentar ao cliente.<br>**Stack:** React 19, TypeScript, Vite, Tailwind, Three.js, Supabase, Gemini, Mercado Pago, Vercel. |

---

## 1. O problema

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** foto/ilustração de marceneiro com caderno e trena (ou colagem: planilha + WhatsApp + desenho à mão). | O microempreendedor de móveis planejados costuma orçar no caderno, desenhar à mão, calcular o corte na calculadora e mandar a proposta pelo WhatsApp.<br>Resultado: **demora para responder o cliente, erros de medida e de material, orçamento sem padrão e pouca "cara de profissional".** Os softwares existentes são caros e pensados para grandes fábricas. |

## 2. O objetivo

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** infográfico simples de 3 passos: *Montar → Visualizar → Orçar/Apresentar*. | Dar ao autônomo uma ferramenta **simples, barata e em português** que faça o trabalho pesado:<br>• montar o móvel com medidas reais;<br>• mostrar ao cliente em 3D e em ambiente;<br>• calcular peças, corte e preço com **os valores dele**;<br>• gerar proposta profissional e acompanhar o cliente. |

## 3. Público-alvo

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** 3 cards (marceneiro autônomo · pequena marcenaria · projetista/loja). | Marceneiros autônomos, pequenas marcenarias e projetistas que atendem poucos clientes por mês, trabalham de casa ou da oficina e precisam parecer profissionais sem pagar por software de fábrica. |

---

## 4. Tour pelo produto

### 4.1 Cadastro, login e planos

| MÍDIA | TEXTO |
|---|---|
| **Vídeo (10–15 s):** criar conta → entrar → tela de projetos. | Autenticação com Supabase (e-mail e senha). Cada usuário só vê os próprios projetos, garantido por **RLS no banco**. Nome do negócio livre (serve para autônomo, não só "marcenaria"). |

### 4.2 Escolher o modelo (catálogo com 95 modelos + foto de referência)

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** grade do seletor de modelos mostrando as fotos de referência, filtrado por família (guarda-roupa, cozinha, banheiro…). | Catálogo com **95 modelos prontos** em 8 famílias: guarda-roupa, armário, cozinha, sala, quarto, banheiro, escritório e personalizado.<br>Cada modelo tem foto de referência, medidas realistas e estilo (acabamento, puxador, rodapé, LED).<br>As 70 fotos novas foram **geradas por IA** e conferidas uma a uma. |

### 4.3 Criar a partir de uma imagem (IA)

| MÍDIA | TEXTO |
|---|---|
| **Vídeo (20 s):** enviar foto/desenho de armário → app sugere o modelo e as medidas → móvel aparece no editor. | O cliente manda uma foto de referência ou um desenho. O **Gemini** lê a imagem e escolhe o modelo mais parecido, estima medidas e acabamentos.<br>Para desenhos de móveis de parede a parede, o app **mapeia a estrutura (colunas, nichos, gavetas, portas) e monta o móvel por grade**.<br>*Limite honesto:* a IA lê a estrutura; as medidas reais o usuário confirma. Formas curvas e livres ficam de fora. |

### 4.4 Montagem peça por peça — 2D e 3D

| MÍDIA | TEXTO |
|---|---|
| **Vídeo (30 s):** arrastar/trocar medidas, ver o 2D atualizar e girar o 3D; mudar cor e puxador. | Editor com **vista 2D (Konva) e 3D (Three.js)**. O motor paramétrico posiciona cada peça (laterais, tampo, base, fundo, prateleiras, divisórias, portas, gavetas) a partir de regras por função da peça.<br>Mais de 30 acabamentos e paleta de cores completa (inclui cor personalizada), puxadores, rodapé, LED e decoração (roupas, livros, louça) para dar escala. |

### 4.5 Editor de grade (armários de parede a parede)

| MÍDIA | TEXTO |
|---|---|
| **Vídeo (20 s):** montar um guarda-roupa grande em colunas, definindo cada célula (nicho, cabideiro, gavetas, porta). | Para móveis grandes, o usuário define **colunas × células**. O sistema gera as peças já com tampo/base/fundo por coluna, caixas de gaveta e cabideiros. Dá para ter **vários módulos no mesmo projeto** (ex.: cozinha em L = dois módulos). |

### 4.6 Orçamento com os preços do próprio marceneiro

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** tela de orçamento com lista de peças, material, ferragens e total. | O preço vem **das tabelas do usuário** (chapa, fita, ferragem, mão de obra, margem) — o app não impõe valores. Sugestão automática de ferragens, importação de peças por CSV e visão financeira. |

### 4.6.1 Plano de corte

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** chapas com as peças encaixadas + botão de PDF/DXF. | Plano de corte otimizado nas chapas, exportável em **PDF e DXF** (para CNC/corte). Reduz desperdício e dá a lista de compra de material. |

### 4.7 Ambiente 3D e foto do cliente

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** móvel dentro de uma sala 3D gerada por código + a mesma peça numa foto real do cliente.<br>**Vídeo (15 s):** girar a peça sobre a foto. | O móvel é mostrado em **ambientes 3D gerados por código** (sala, cozinha, quarto, banheiro, escritório) e também sobre a **foto do ambiente do cliente**, podendo ser girado em vários ângulos.<br>Renderização fotorrealista opcional por IA (Gemini), com cota por plano. |

### 4.8 Proposta profissional e aprovação pelo cliente

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** proposta em PDF (capa com imagens, itens, valores, termos).<br>**Vídeo (15 s):** cliente abre o link e aprova/pede ajuste. | Proposta em PDF com a marca do profissional, termos (pagamento, prazo, garantia) e texto de apresentação gerado por IA.<br>O cliente recebe **um link**, vê a apresentação e **responde online** (aprova ou pede alteração); o marceneiro vê a resposta no sistema. |

### 4.9 Gestão do negócio (CRM leve)

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** painéis de Clientes, Agenda e Financeiro; funil de etapas do projeto. | Cadastro de clientes, etapas do projeto, agenda de eventos (visita, medição, montagem) e controle de pagamentos/entradas. Portfólio público opcional com os projetos que o marceneiro quiser exibir. |

### 4.10 Planos e pagamento

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** tela de planos (mensal/anual, Pro e Empresarial). | Planos **Pro** e **Empresarial**, mensais e anuais, com checkout via **Mercado Pago (assinatura recorrente)**. Limites por plano: nº de projetos, uso diário de IA, marca d'água e múltiplos usuários. |

### 4.11 Ajuda para quem nunca usou

| MÍDIA | TEXTO |
|---|---|
| **Vídeo (10 s):** abrir o botão de ajuda e navegar pelos tutoriais. | Botão de ajuda em cada área com passo a passo ilustrado — pensado para quem nunca mexeu em software de projeto. |

---

## 5. Por dentro: arquitetura e decisões técnicas

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** diagrama de arquitetura (React/Vite ⇄ Supabase [Auth · Postgres/RLS · Storage · Edge Functions] ⇄ Gemini · Mercado Pago), deploy na Vercel. | **Front-end:** React 19 + TypeScript estrito, Vite, Tailwind v4, Three.js/R3F, Konva, jsPDF.<br>**Back-end:** Supabase — Auth, Postgres com RLS, Storage e **Edge Functions** (IA, assinatura, webhook).<br>**IA:** Gemini para imagem e para texto/JSON estruturado, sempre **chamado pelo servidor**; a chave nunca vai ao navegador.<br>**Deploy:** Vercel (SPA) com repositório no GitHub. |

### 5.1 Motor paramétrico

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** trecho de código/fluxo "medidas → peças → 2D/3D → corte → preço". | Em vez de "desenhar", o sistema **calcula**: a partir de largura, altura, profundidade e do modelo, gera cada peça com suas medidas. O mesmo conjunto de peças alimenta o 2D, o 3D, o orçamento, o plano de corte e o DXF — **uma fonte da verdade**. |

### 5.2 IA com limites e segurança

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** esquema "usuário → Edge Function (valida login, cota, imagem) → Gemini → resposta validada". | A IA **sugere, o código decide**: a resposta é validada contra listas fechadas (modelos, acabamentos, medidas com limites). Cota diária por plano, validação de tipo/tamanho da imagem e prompts guardados no servidor. |

### 5.3 Segurança e pagamentos

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** diagrama do fluxo de assinatura e webhook. | RLS em todas as tabelas; o **webhook do Mercado Pago não confia no corpo da requisição** — reconsulta a assinatura na API do MP antes de liberar o plano. Limites de plano são aplicados no banco (função SQL e trigger), não só na interface. |

### 5.4 Qualidade

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** saída do script de verificação com todos os checks passando. | Script de verificação com **~250 checagens automáticas**: todos os 95 modelos montam sem erro, plano de corte, DXF, módulos, planos/cotas, importação CSV, finanças e geração por grade. |

---

## 6. Desafios e o que aprendi

| MÍDIA | TEXTO |
|---|---|
| **Imagem:** antes/depois de um bug visual (ex.: imagens de referência erradas → corrigidas). | • **Converter imagem em 3D com precisão** exige separar o que a IA faz bem (ler estrutura) do que o código faz bem (peças, corte, preço).<br>• **Peças que excedem a chapa** (tampos largos) levaram a gerar por coluna.<br>• **Segurança de pagamento:** nunca confiar no webhook sem reconsultar.<br>• **Geração em lote de imagens por IA:** prompts errados geraram imagens repetidas — detectado com folha de contato e regenerado.<br>• **Migrações incrementais:** a gravação do projeto funciona mesmo antes de novas colunas existirem. |

## 7. Resultados e números para citar

- **95 modelos** prontos em 8 famílias, todos com foto de referência
- **~250 verificações automáticas** passando
- Editor 2D + 3D, orçamento, plano de corte (PDF/DXF), proposta, CRM leve e planos pagos em um app só
- Em produção na Vercel

## 8. Próximos passos

Comissão e permissões por usuário, realidade aumentada real (hoje exporta GLB), formas livres/curvas, exibição multi-módulo no ambiente 3D e importação direta de CAD.

---

## Checklist de mídia para gravar/capturar

**Imagens (PNG, 1600 px):** capa · seletor de modelos · editor 2D · 3D girando · grade · orçamento · plano de corte · ambiente 3D · foto do cliente · proposta PDF · painel de clientes/agenda/financeiro · planos · diagrama de arquitetura.

**Vídeos curtos (MP4, 10–30 s, sem som ou com legenda):**
1. Criar a partir de uma foto/desenho (IA)
2. Montar e mudar acabamento no 3D
3. Montar um guarda-roupa por grade
4. Cliente aprovando a proposta pelo link
5. (Opcional) Tour completo de 60–90 s para a abertura do portfólio

**Dica de gravação:** use o app em produção, janela 1280×720, tema claro, sem dados pessoais reais; no Windows grave com `Win + G` ou OBS.

## Texto curto para o card do portfólio (1 parágrafo)

> Sistema web para marceneiros autônomos montarem móveis planejados peça por peça em 2D/3D, gerar orçamento e plano de corte com seus próprios preços, apresentar o projeto ao cliente (inclusive sobre a foto do ambiente) e gerenciar clientes, agenda e financeiro. Inclui IA que cria o móvel a partir de uma foto ou desenho, catálogo de 95 modelos e assinatura via Mercado Pago. React · TypeScript · Three.js · Supabase · Gemini · Vercel.
