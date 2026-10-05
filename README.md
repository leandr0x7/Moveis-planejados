# Sistema de Móveis Planejados

Base estrutural para um sistema web de criação **paramétrica** de móveis sob
medida, voltado a marceneiros e projetistas. Peça por peça, o usuário monta o
móvel, visualiza o desenho proporcional em 2D e em 3D, encaixa o móvel na foto
do ambiente real do cliente e recebe um orçamento automático (chapas +
ferragens + margem de lucro). Toda a precisão (medidas, encaixes, custos) vem de
matemática determinística e regras de negócio explícitas; a IA é opcional e só
escreve o texto da proposta.

## Como o sistema funciona

Ao criar um projeto o usuário escolhe um **grupo** (guarda-roupa, cozinha, sala,
quarto) e um de **até 3 modelos** com foto de referência e prévia 3D — 12 modelos
prontos, do armário de 2 portas ao guarda-roupa de correr, do balcão com gaveta ao
buffet. Escolhe medidas e **acabamento** (15 acabamentos, 5 tipos de puxador, rodapé
ou pés, LED, decoração) e cria: as peças saem com as medidas exatas dos vãos.

Quatro passos, na barra do topo do editor:

1. **Montar** — escolhe o tipo de móvel e as medidas; o sistema gera as peças
   encaixadas. Dá para acrescentar, duplicar e mover peças, vendo o móvel em 3D,
   em 2D montado ou em peças soltas.
2. **Preços** — cada peça mostra o valor calculado (custo do material + lucro
   desejado) e o usuário pode digitar o **valor dele**. Ferragens e serviços
   (montagem, frete…) entram na soma. O total do cliente é sempre a soma das
   linhas; custo e lucro só aparecem para o dono.
3. **Ambiente** — o móvel na **foto do cliente** ou em um **cenário 3D pronto**
   (sala, cozinha, quarto, escritório): cômodo, objetos e móvel são arrastáveis
   no piso, com paredes/piso/medidas ajustáveis e o ângulo do slide fixável.
4. **Proposta** — texto de abertura (com IA), PDF e link público para o cliente.

O **3D é detalhado**: madeira com veio, laminado, espelho, puxadores, folga entre
portas, gavetas com caixa, rodapé, fita de LED e decoração dentro do móvel; portas e
gavetas **abrem**. E cada ambiente pode virar uma **imagem realista de catálogo**
com IA (`Imagem realista` no passo Ambiente): a partir do cenário 3D, da foto do
cliente com o móvel encaixado, ou só de uma foto/desenho.

Na tela inicial ficam os projetos salvos; em **Configurações** o usuário cadastra
o nome da marcenaria e os **próprios materiais e ferragens, com o preço dele**.

## Stack

- **Frontend:** React 19 + Vite + TypeScript (strict) + Tailwind CSS v4
- **Visualização 2D:** Konva.js / `react-konva` (canvas de alta performance)
- **Visualização 3D:** `three` + `@react-three/fiber` + `@react-three/drei`
- **PDF:** `jspdf` + `jspdf-autotable`, gerado no navegador
- **Rotas:** `react-router-dom`
- **Backend / Banco de dados:** Supabase (PostgreSQL + Auth + Storage)

## Estrutura do projeto

```
supabase/
  schema.sql        # Tabelas, constraints, índices e Row Level Security
  seed.sql          # Dados de exemplo (materiais e ferragens)
  apresentacoes.sql # Fase 3: ambientes, link público e buckets de Storage
  fase4.sql         # Fase 4: catálogo por usuário, preço por peça, perfil e cenários 3D
  fase5.sql         # Fase 5: estilo do móvel, novos modelos, imagem de IA e cota diária
  functions/
    gerar-proposta/       # Edge Function: texto de abertura da proposta (Gemini)
    renderizar-ambiente/  # Edge Function: imagem realista do ambiente (Gemini) + prompts.ts

scripts/
  verify-assembly.ts          # Verificação da matemática do sistema (npm run verify)

src/
  types.ts                    # Interfaces TypeScript de todas as entidades
  lib/
    calculator.ts             # Core Engine: área, aproveitamento de chapa e orçamento
    assembly.ts               # Motor de montagem 2D: posiciona cada peça no móvel
    assembly3d.ts             # Dá volume ao móvel montado (caixas 3D em mm)
    perspective.ts            # Câmera pinhole: casa a cena 3D com a foto do ambiente
    furnitureTypes.ts         # Tipos de móvel, papéis e medidas ideais dos vãos
    validation.ts             # Regras de validação dimensional e de negócio
    report.ts                 # Relatório em duas versões (interna e do cliente)
    reportPdf.ts              # PDF: capa, um slide por ambiente e o relatório
    presentation.ts           # Snapshot publicado e token do link do cliente
    quote.ts                  # Orçamento peça por peça: valor de venda de cada item
    rooms.ts                  # Cenários 3D: cômodos, objetos, encaixe e limites
    catalogStore.ts           # Materiais e ferragens do usuário (Supabase ou local)
    profileStore.ts           # Dados da marcenaria que assinam a proposta
    ai.ts                     # Texto de abertura da proposta (Edge Function + reserva)
    aiRender.ts               # Imagem realista por IA: pedido, erros e descrição do móvel
    finishes.ts               # Acabamentos, puxadores, rodapé e estilo do móvel
    proceduralTextures.ts     # Veio de madeira, laminado, cimento e pisos, gerados no canvas
    handleLayout.ts           # Onde o puxador fica em porta e gaveta (regra pura)
    decor.ts                  # Vãos internos e objetos de decoração (roupas, livros, louças)
    projectStorage.ts         # Salvar, reabrir e publicar (Supabase + Storage)
    auth.ts                   # Login por senha e link mágico
    photo.ts                  # Leitura, redução e composição das fotos
    materialColors.ts         # Paleta única compartilhada por 2D, 3D e slides
    format.ts                 # Formatação (moeda, medidas, datas)
    catalogData.ts            # Catálogo local de exemplo (fallback sem Supabase)
    supabaseClient.ts         # Cliente Supabase único, configurável via .env
  hooks/
    useContainerSize.ts       # Tamanho responsivo do container para os canvas
    useHistoryState.ts        # Estado com desfazer/refazer rotulado
    useSession.ts             # Sessão do usuário observada em tempo real
    useSlideExporter.tsx      # Renderiza os slides fora da tela para PDF e link
  components/
    FurnitureBuilder.tsx      # Estúdio: estado do projeto e navegação entre telas/passos
    HomeScreen.tsx            # Tela inicial: projetos salvos e novo projeto
    SettingsDialog.tsx        # Marcenaria, materiais e ferragens com o preço do usuário
    RoomEditor.tsx            # Editor do cenário 3D (arrastar, girar, cores, ângulo)
    AiRenderPanel.tsx         # Painel "Imagem realista (IA)" dos ambientes
    ModelPreview3D.tsx        # Prévia 3D do modelo na tela de abertura do projeto
    editor/
      PiecesPanel.tsx         # Passo Montar: lista de peças
      PieceForm.tsx           # Formulário de nova peça
      StylePicker.tsx         # Acabamento, puxador, base e detalhes (abertura e editor)
      PricingStep.tsx         # Passo Preços: valor de cada item e total do cliente
    FurnitureTypePicker.tsx   # Tela inicial: tipo de móvel e medidas do módulo
    AssemblyView.tsx          # Móvel MONTADO em 2D (por fora / por dentro / explodida)
    Furniture3D.tsx           # Aba 3D: órbita, ver por dentro, vista explodida
    AmbienteEditor.tsx        # Encaixe do móvel na foto real (calibração + arraste)
    ApresentacaoWorkspace.tsx # Ambientes + relatório + PDF + publicar link
    SlideShow.tsx             # Modo apresentação em tela cheia
    ReportView.tsx            # Relatório na tela, com alternância de audiência
    AuthGate.tsx              # Login (senha + link mágico)
    PieceCanvas.tsx           # Peças soltas em escala proporcional (Konva)
    three/
      FurnitureModel.tsx      # As malhas do móvel, sem câmera (reusado em tudo)
      AmbienteCanvas.tsx      # Cena transparente sobre a foto, câmera calibrada
      StudioLighting.tsx      # Luz de estúdio, sombra suave e pós-processamento (AO, bloom)
      FurnitureModel.tsx      # O móvel detalhado: acabamento, puxadores, gavetas, abre e fecha
      FurnitureDecor.tsx      # Roupas, livros e louças dentro do móvel
      Handle.tsx              # Puxadores: barra, perfil, cava, botão
      boardGeometry.ts        # Peça de MDF com quinas arredondadas e UVs em metros
      finishMaterials.ts      # Materiais em cache (acabamentos, puxadores, pisos)
      RoomCanvas.tsx          # Cenário 3D completo (editor e exportação do slide)
      RoomAssetMesh.tsx       # Objetos do cenário (sofá, cama, geladeira…)
  pages/
    Apresentacao.tsx          # Página pública do cliente (/p/:token)
  App.tsx
  main.tsx
```

## Como rodar

```bash
npm install
npm run dev
```

A aplicação abre em modo **catálogo local**: materiais e ferragens de exemplo
(`src/lib/catalogData.ts`) já vêm carregados, então dá para testar o builder
completo sem nenhuma configuração adicional.

### Conectando ao Supabase (opcional)

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Rode as migrações no SQL Editor, nesta ordem: `supabase/schema.sql`,
   `supabase/seed.sql` (dados de exemplo), `supabase/apresentacoes.sql`
   (ambientes, link público e buckets de Storage) e `supabase/fase4.sql`
   (catálogo por usuário, preço por peça, perfil da marcenaria e cenários 3D) e
   `supabase/fase5.sql` (estilo do móvel, novos modelos, imagem de IA e cota).
   Todos são idempotentes.
3. Copie `.env.example` para `.env.local` e preencha com a URL e a chave
   anônima do seu projeto (`Project Settings > API`).
4. Reinicie `npm run dev`. O `FurnitureBuilder` detecta as credenciais
   automaticamente e passa a carregar `materials`/`hardware` do Supabase em
   vez do catálogo local (indicado no cabeçalho da aplicação).

Com as credenciais preenchidas, o app passa a **exigir login** e libera salvar,
reabrir e publicar. Sem elas, continua abrindo direto em modo local: dá para
desenhar, orçar, ver em 3D, encaixar na foto e baixar o PDF — só não dá para
salvar nem gerar link, e o cabeçalho mostra "modo local".

> As peças gravadas usam o mesmo `id` que têm na tela, porque as posições
> manuais são indexadas por `<id da peça>#<unidade>`. Por isso o catálogo
> precisa vir do banco (ids UUID) para salvar: se as peças estiverem usando o
> catálogo local de exemplo, o app avisa em vez de gravar dados quebrados.

### IA com o Gemini (texto e imagem)

Duas Edge Functions usam **uma chave só**, o secret `GEMINI_API_KEY` (Supabase ›
Edge Functions › Secrets, ou `supabase secrets set GEMINI_API_KEY=...`). A chave
**nunca** vai para o navegador.

| Função | O que faz | Modelo (troca por secret) |
|---|---|---|
| `gerar-proposta` | texto de abertura da proposta; nunca cita preço | `gemini-3.1-flash-lite` (`GEMINI_TEXT_MODEL`) |
| `renderizar-ambiente` | imagem realista do ambiente | `gemini-3.1-flash-image` (`GEMINI_IMAGE_MODEL`) |

Segurança e custo — a imagem custa dinheiro da chave e o cadastro é aberto:

- as duas funções conferem o **usuário logado** (a chave anônima do app é pública
  e passaria só com `verify_jwt`);
- **cota diária por usuário** (`ai_usage`, `fase5.sql`): 20 imagens e 60 textos por
  dia, ajustáveis por `AI_DAILY_LIMIT` e `AI_DAILY_TEXT_LIMIT`. A cota é reservada
  antes de chamar a IA e devolvida se ela falhar; o usuário não consegue zerá-la;
- o **prompt fica no servidor** (`renderizar-ambiente/prompts.ts`): o navegador só
  manda campos estruturados, nunca texto livre para o modelo.

Sem a função publicada ou sem a chave, o texto cai num modelo pronto (e a tela avisa
que não foi IA) e o painel de imagem mostra o motivo.

### Recuperação de senha

Em Authentication › URL Configuration, coloque a URL do app em "Site URL" e em
"Redirect URLs": o e-mail de recuperação volta para ela e o app pede a nova senha.

### Rotas

| Rota | O que é |
|---|---|
| `/` | editor, atrás do login |
| `/entrar` | tela de login (redireciona para o editor quando já há sessão) |
| `/p/:token` | apresentação do cliente: pública, sem login e sem WebGL |

Como as rotas são client-side (`BrowserRouter`), a hospedagem precisa devolver
`index.html` para qualquer caminho — senão o link `/p/token` do cliente cai em
404 ao ser aberto direto. Na Vercel/Netlify isso é o comportamento padrão para
SPA; em Nginx é um `try_files $uri /index.html;`.

## Motor de cálculo (`src/lib/calculator.ts`)

Todas as funções são **puras e determinísticas** (mesma entrada → mesma
saída), usam arredondamento seguro (`safeRound`) para nunca produzir `NaN` ou
dízimas de ponto flutuante, e nunca lançam exceção para dados de negócio
inválidos — isso é responsabilidade de `validation.ts`.

- `calculatePieceArea(width, height, quantity)` — área unitária e total em m².
- `calculateSheetFit(pieceWidth, pieceHeight, sheetWidth, sheetHeight, kerf, wasteFactor)`
  — testa as duas orientações da peça (normal e rotacionada 90°) e retorna
  quantas peças cabem por chapa, já descontando a folga da serra
  (`DEFAULT_CUTTING_KERF_MM = 4mm`) e aplicando um fator de aproveitamento
  realista (`DEFAULT_SHEET_WASTE_FACTOR = 0.85`, ou seja, 85%).
- `calculateSheetsNeeded(totalUnits, piecesPerSheet)` — número inteiro de
  chapas a comprar (sempre arredondado para cima).
- `calculateMaterialsBreakdown(pieces, materials)` — agrupa peças por
  material e calcula área, chapas necessárias e custo por grupo.
- `calculateHardwareBreakdown(selections, catalog)` — custo de cada ferragem
  selecionada.
- `calculateBudget(pieces, materials, hardwareSelections, hardwareCatalog, profitMarginPercent)`
  — função principal: devolve um objeto `BudgetResult` completo com custo de
  chapas, custo de ferragens, subtotal, valor e percentual de margem, e preço
  final sugerido.

### Validação (`src/lib/validation.ts`)

- `validateComponentInput` — nome obrigatório, dimensões entre 10mm e
  4000mm, quantidade inteira entre 1 e 500, material selecionado.
- `validateHardwareSelection` — ferragem selecionada e quantidade positiva.
- `validateProfitMargin` — margem entre 0% e 500%.

Essas mesmas faixas (10–4000mm, quantidade 1–500) são replicadas como `CHECK
constraints` no schema SQL, como defesa em profundidade.

## Montagem do móvel (`src/lib/assembly.ts` + `furnitureTypes.ts`)

O projeto começa pela escolha do **tipo de móvel** e das medidas externas do
módulo. A partir disso o sistema gera todas as peças com medidas exatas e as
posiciona montadas na vista frontal 2D.

### Papéis estruturais

Cada peça tem um `role`, que é o que permite saber **onde ela encaixa**:
`lateral`, `base`, `tampo`, `fundo`, `prateleira`, `porta`, `divisoria`,
`gaveta_frente` e `outro` (peça sem encaixe). O papel é deduzido do nome
(`inferRoleFromName`) e pode ser trocado a qualquer momento na lista de peças.

O papel define a **orientação** e, por consequência, como a peça aparece de
frente:

| Orientação | Papéis | Como aparece de frente |
|---|---|---|
| `vertical` | lateral, divisória | faixa estreita = espessura |
| `horizontal` | base, tampo, prateleira | faixa baixa = espessura |
| `frontal` | fundo, porta, frente de gaveta | largura × altura reais |

### Construção adotada

Padrão "caixa fechada" da marcenaria brasileira: laterais correndo a altura
total, tampo e base **entre** as laterais, fundo e prateleiras no vão interno.
Para um módulo de largura `W`, altura `H`, profundidade `D` e material de
espessura `T`, o vão interno é `(W - 2T) × (H - 2T)`.

`suggestDimensionsForRole` é a **única fonte** dessa matemática — tanto a
geração automática de peças quanto o botão "usar medidas do vão" no formulário
consomem a mesma função, então nunca divergem. Medidas que dividem um vão
entre várias peças (portas, frentes de gaveta) são arredondadas **para baixo**,
para que a soma nunca passe da abertura.

### Conferência de medidas (`snapped`)

`computeAssembly` compara a medida informada com a medida ideal do vão. Dentro
da tolerância (`DEFAULT_SNAP_TOLERANCE_MM = 3mm`) a peça é marcada como
`snapped` e desenhada com contorno normal; fora dela, o contorno fica
tracejado em âmbar e um aviso aparece no painel "Conferência da montagem".

### Arrastar com ímã

Nos modos "por fora" e "por dentro" as peças podem ser arrastadas. Durante o
arraste, `snapDragPosition` alinha a peça e desenha linhas-guia mostrando o
alinhamento encontrado. Os eixos X e Y são resolvidos de forma independente,
como nas ferramentas de design.

Os alinhamentos são avaliados por **prioridade**, não apenas por distância:

| Prioridade | Alinhamento |
|---|---|
| 0 | Bordas e faces internas do módulo (a estrutura da caixa) |
| 1 | Bordas das outras peças posicionadas |
| 2 | Centros (do módulo e das peças) |

Um alinhamento de prioridade menor sempre vence, mesmo estando mais distante.
Sem essa regra, grudar uma prateleira na face interna da lateral podia ser
"roubado" por uma coincidência de centro com a borda de uma porta que passasse
1mm mais perto — comportamento que o `npm run verify` cobre explicitamente.

A tolerância do ímã é definida em **pixels de tela**
(`DRAG_SNAP_TOLERANCE_PX = 12`) e convertida para mm pela escala do canvas,
para que a "força" do ímã seja sempre a mesma visualmente, em qualquer zoom.
O arraste é limitado (`clampToModuleArea`) a meio módulo de margem, para que
nenhuma peça se perca fora do enquadramento.

### Posição manual vs. automática

Por padrão a posição de cada peça é derivada do papel estrutural. Ao arrastar,
a unidade ganha uma **posição manual** que sobrescreve a automática, guardada
em `manualPositions` e indexada por `placementKey(pieceId, unitIndex)` — a
chave é por *unidade*, então mover a segunda prateleira de um conjunto de três
não desloca as outras duas. Peças movidas ganham contorno azul e um ponto azul
no canto, e o motor avisa quando uma peça foi arrastada para fora do módulo.

### Desfazer / refazer

Toda alteração estrutural (adicionar, remover, duplicar, mudar papel, mover,
mexer em ferragens, gerar o móvel) passa por `commit` do
`useHistoryState`, que guarda snapshots rotulados do projeto. Há três formas
de reverter um movimento acidental:

1. **Ctrl+Z / botão Desfazer** — reverte qualquer ação, com o rótulo da ação
   visível no botão e na barra abaixo do cabeçalho (`Ctrl+Shift+Z` ou `Ctrl+Y`
   para refazer). Dentro de campos de texto o atalho é deixado para o
   navegador, que desfaz a digitação.
2. **"Voltar ao encaixe"** — devolve uma peça específica à posição do papel
   estrutural, disponível na lista de peças e no canvas.
3. **"Restaurar todas"** — limpa todas as posições manuais de uma vez.

O reducer do histórico resolve o próximo estado internamente e é puro, o que
evita que o modo estrito do React (que executa atualizações duas vezes em
desenvolvimento) empilhe entradas duplicadas.

## Volume em 3D (`src/lib/assembly3d.ts`)

O 3D não é um segundo desenho: é o **mesmo** móvel de `computeAssembly` com o
eixo que faltava. X, Y, largura e altura vêm intactos do motor 2D já verificado
e só a profundidade é derivada, então as duas vistas não têm como divergir —
inclusive as posições manuais da Fase 2, que continuam valendo no 3D.

Convenção: origem no canto superior esquerdo da **frente** do módulo, X para a
direita, Y para baixo, Z para o fundo, tudo em mm. Como o significado das
medidas muda com a orientação da peça, a profundidade sai da mesma regra que a
vista frontal usa:

| Orientação | Profundidade da peça é... |
|---|---|
| `vertical` (lateral, divisória) | a "largura" cadastrada |
| `horizontal` (tampo, base, prateleira) | a "altura" cadastrada |
| `frontal` (fundo, porta, gaveta) | a espessura |

E o **início** em Z reproduz a construção real:

| Papéis | Posição em profundidade |
|---|---|
| lateral, tampo, base | correm a caixa inteira (z de 0 até `D`) |
| fundo, prateleira, divisória | alinham com as costas — o que gera o recuo frontal de 20mm da prateleira |
| porta, frente de gaveta | sobrepõem a frente, em z **negativo**, como porta de sobrepor |

`toScenePoint` converte para a cena (metros, Y para cima) e ao mesmo tempo troca
a referência: na cena o móvel fica centrado na largura, **apoiado no piso**
(y = 0) e com as costas no plano z = 0, que é onde a parede está. Assim,
encostar o móvel na parede é a posição natural e não uma coincidência de
números — é o que faz o mesmo modelo servir para a aba 3D e para a foto.

A aba **3D** tem órbita, "por dentro" (esconde portas e frentes, reaproveitando
`FRONT_COVER_ROLES` do 2D) e um slider de vista explodida, onde cada papel se
afasta na direção em que é montado. Ela entra por `React.lazy`: o `three` é
maior que todo o resto do app, e quem só está orçando não o baixa.

## Ambientes: o móvel na foto real (`src/lib/perspective.ts`)

A foto é tratada como o que ela é — a projeção de uma câmera pinhole. Se a
câmera virtual tiver a mesma abertura de lente, a mesma altura e a mesma
inclinação da câmera que tirou a foto, um armário de 2,10m a 3m de distância
aparece exatamente do tamanho que apareceria se estivesse lá.

São duas etapas na tela:

1. **Calibrar a foto** — arrastar a linha do horizonte e ajustar a lente e a
   altura da câmera (padrão 1500mm, altura dos olhos) até a grade azul de 50cm
   acompanhar o rodapé e as linhas do piso. A inclinação sai do horizonte por
   `pitch = atan((2·fraçãoDoHorizonte − 1) · tan(fov/2))`.
2. **Posicionar o móvel** — arrastar direto na imagem. O ponteiro é projetado no
   plano do piso (`floorPointFromPhoto`), então o móvel **desliza no chão** com a
   perspectiva correta em vez de flutuar por cima da foto. O arraste move pelo
   deslocamento do ponto agarrado, então o móvel não salta para debaixo do
   cursor.

O realismo vem de `ContactShadows` (a sombra de contato no piso, que faz o móvel
"pousar" na foto) mais luz direcional com direção e intensidade ajustáveis para
acompanhar a luz da foto. Cada ambiente é um slide, com título e observação,
reordenável, e há modo apresentação em tela cheia.

**Limite honesto:** o móvel é sempre desenhado na frente da foto. Se houver um
vaso ou uma cadeira entre a câmera e a parede, o móvel vai passar por cima. A
recomendação prática é fotografar a parede desimpedida.

Fotos são reduzidas na entrada para 1920px no maior lado (`src/lib/photo.ts`):
foto de celular tem 4000px e vários MB, o que estouraria memória, PDF e upload
sem nenhum ganho de qualidade na apresentação.

## Relatório em duas versões (`src/lib/report.ts`)

A diferença entre as versões é **regra de negócio**, não estética:

| | Interna (oficina) | Cliente |
|---|---|---|
| Chapas | custo por chapa, nº de chapas, área | — |
| Ferragens | custo unitário e total | valor de venda de cada uma (ou só "incluída", sem o detalhe por peça) |
| Peças | lista de corte com medidas | valor de venda de cada peça (opcional) |
| Lucro | percentual e valor efetivos | — |
| Serviços | valor cobrado | valor cobrado |
| Total | preço final cobrado | investimento total (soma das linhas) |

"Valor de venda" é o que o usuário digitou na peça ou, em branco, a fatia do custo
do material daquela peça mais o lucro desejado (`quote.ts`). O cliente vê o valor
de cada item, mas nunca o custo que o gerou. Quem preferir esconder o detalhe
desmarca "Mostrar o valor de cada peça ao cliente" no passo Preços.

O modelo do cliente é construído **sem sequer ler** os campos de custo, e o
`npm run verify` confere que nenhum número interno aparece no JSON dele — nem em
texto. Vazar custo de compra num orçamento não quebra a tela, só o preço do
marceneiro, então isso é testado explicitamente e não deixado para revisão.

O PDF (`reportPdf.ts`) sai com capa, uma página por ambiente e o relatório da
audiência escolhida, gerado no navegador, sem servidor.

## Link do cliente (`/p/:token`)

Publicar significa **achatar** cada ambiente em um JPEG (foto + móvel já
compostos) e guardar o conjunto como um snapshot imutável. A página do cliente é
um carrossel de imagens mais o relatório em HTML: abre em qualquer celular, sem
login e sem WebGL, e continua mostrando exatamente o que foi aprovado mesmo que
o projeto mude depois. Republicar gera outro snapshot.

Duas proteções que valem explicar:

- **O que é publicado é sempre o relatório do cliente**, independente da aba
  aberta na tela, e `buildPresentationSnapshot` **recusa** um modelo interno.
- **O token não é consultável por listagem.** A tabela `project_shares` não tem
  policy de select para `anon`; a leitura pública passa só pela função
  `get_apresentacao(token)`, marcada `security definer` com
  `set search_path = public`, que devolve apenas aquele snapshot. Sem isso, uma
  chave anônima poderia listar as apresentações de todos os clientes.

O token tem 24 caracteres de um alfabeto sem `l`, `1`, `o` e `0` (~120 bits):
não é adivinhável e sobrevive a ser ditado por telefone.

Buckets: `ambientes` é **privado** (fotos originais, para reeditar depois, lidas
por URL assinada) e `apresentacoes` é **público** (só os slides já compostos).
Em ambos, cada usuário só mexe na própria pasta, cujo primeiro nível é o `uid`.

### Verificação

```bash
npm run verify
```

São 94 verificações determinísticas. Geometria de um armário 800×2100×560mm com
MDF de 18mm: medidas do template, posição de cada peça, distribuição uniforme
das prateleiras, centralização das portas, ordem de profundidade, detecção de
medidas fora do vão, prioridade do ímã, isolamento das unidades ao arrastar,
limites do arraste e retorno ao encaixe automático.

E, da Fase 3:

- **3D:** laterais e tampo ocupando a profundidade cheia, prateleira recuada
  20mm da frente, fundo atrás, porta em z negativo, laterais + vão fechando a
  largura do módulo, móvel apoiado no piso e com as costas no plano da parede,
  direções da vista explodida.
- **Perspectiva:** horizonte no centro dá inclinação zero; horizonte acima do
  centro dá câmera olhando para baixo; ida e volta horizonte ↔ inclinação e
  piso ↔ foto são reversíveis; a borda de baixo da foto cai em
  `altura / tan(fov/2)` (forma fechada, derivada independente da
  implementação); dobrar a distância reduz o móvel à metade.
- **Relatório:** as duas versões cobram o mesmo valor, e a do cliente não contém
  custo de chapa, custo de ferragem, subtotal, margem nem a palavra "margem".
- **Publicação:** a versão interna é recusada, o snapshot do cliente é aceito, e
  os tokens são válidos, únicos e sem caracteres ambíguos.

## Interface (`FurnitureBuilder.tsx`)

- **Tela inicial (`FurnitureTypePicker.tsx`):** escolha do tipo de móvel,
  medidas do módulo e material estrutural, com prévia da lista de peças que
  será gerada e do vão interno resultante.
- **Formulário lateral:** adiciona peças (nome, papel estrutural, largura,
  altura, espessura, material, quantidade), com botão para preencher
  automaticamente as medidas do vão conforme o papel; e ferragens (com soma
  automática de quantidade ao repetir a mesma ferragem).
- **Móvel montado (`AssemblyView.tsx`):** vista frontal 2D com as peças
  encaixadas, em três modos — **por fora** (fechado), **por dentro** (esconde
  portas e frentes de gaveta) e **explodida** (peças afastadas na direção em
  que são montadas). Nos dois primeiros modos as peças são arrastáveis com
  ímã; na explodida o arraste é desativado, porque ali as peças já estão
  deslocadas de propósito e mover teria significado ambíguo.
- **Cabeçalho:** salvar/abrir projeto, desfazer/refazer com o rótulo da ação,
  alternância entre as visualizações, botão para refazer o módulo e a chave
  entre os dois espaços de trabalho: **Projeto** (desenhar) e **Apresentação**
  (ambientes, relatório, PDF e link).
- **Peças soltas (`PieceCanvas.tsx`):** desenha todas as peças na **mesma
  escala**, preservando proporção real entre elas; atualiza instantaneamente
  a cada alteração de medida; clique em uma peça no canvas ou na lista para
  destacá-la (seleção bidirecional).
- **Total no passo Montar:** o botão "Definir preços" mostra o total do cliente
  (`calculateQuote`) recalculado a cada alteração; o detalhamento fica no passo
  Preços.

### Desfazer também nos ambientes

Os ambientes fazem parte do estado versionado do projeto, então calibração,
posição, luz, título e observação também são reversíveis por Ctrl+Z. Para que
arrastar um slider não deixasse centenas de passos para trás, `commit` aceita
uma `coalesceKey`: enquanto o usuário mexe no **mesmo** controle, o histórico
substitui a entrada em vez de empilhar, e desfazer volta ao valor de antes de ele
começar a mexer. Trocar de controle começa um passo novo — sem timer, então o
comportamento é determinístico.

## Próximos passos sugeridos

- Revogar e listar apresentações publicadas na interface (a tabela já tem
  `revoked` e `expires_at`; falta a tela).
- Textura e fita de borda no 3D, para diferenciar acabamento por face.
- Oclusão na foto: permitir marcar uma região da imagem (um vaso, uma cadeira)
  que deve aparecer **na frente** do móvel.
- Algoritmo de nesting 2D mais sofisticado (bin packing real) em vez da grade
  simples usada em `calculateSheetFit`, e desenho do plano de corte por chapa.
- Edição inline das medidas de peças já adicionadas (hoje é remover + recriar).
- Vários módulos por projeto (hoje é um módulo por projeto).

## Conferência visual do 3D (só desenvolvimento)

Para comparar o 3D de cada modelo em tamanho fixo, sem depender do tamanho da janela:

```bash
# PowerShell: DEV_SHOTS_DIR liga o receptor de capturas do vite.config.ts
$env:DEV_SHOTS_DIR = "$env:TEMP\shots"; npm run dev
```

Depois abra `/__harness?type=guarda_roupa_gavetas&view=iso&open=1&name=teste` (ou
`?scene=room&room=quarto&type=rack_tv`). A página renderiza a cena em 1400×900 e
grava `teste.jpg` na pasta. A rota só existe em `npm run dev`, e sem `DEV_SHOTS_DIR`
o receptor não faz nada.
