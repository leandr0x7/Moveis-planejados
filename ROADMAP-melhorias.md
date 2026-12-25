# Roteiro — Melhorias do Sistema de Móveis Planejados com IA

> Handoff para continuar o trabalho num chat novo. **Fixe o modelo em Opus 5.6 (alto)
> com `/model` antes de começar.**

## Contexto fixo
- **Repo:** `leandr0x7/Moveis-planejados` · **branch de trabalho:** `main-8kvecc` (desenvolver só nela).
- **Supabase project id:** `fucatygtfgntaqvshrzd` · **Vercel:** `moveis-planejados-ashen.vercel.app`.
- **Fonte da tarefa:** `documento-melhorias-teste-exaustivo-2026-12-24.md` (upload), com melhorias P0/P1/P2.
- **Commits:** terminar com o rodapé de atribuição da sessão (`Co-Authored-By: Claude ...` + `Claude-Session:`). **Não criar PR sem pedido.**
- **Verificação antes de cada commit:** `npx tsc --noEmit` · `npm run verify` · `npm run lint` (só sobra 1 aviso pré-existente em `tutoriais/src/Tutorial.tsx`) · `npm run build`.

## ✅ Feito (commitado e no ar em `main-8kvecc`)
- **P0 completo:**
  - Chapas pelo plano de corte real (encaixe das peças), não por tipo de peça.
  - Caixa de gaveta (laterais/traseira/fundo) entra nas peças e no corte.
  - Fórmula do preço explicada na aba Preços (chapas + ferragens + serviços + lucro).
  - Cor da estrutura 3D segue o material escolhido + selo "imagem ilustrativa".
  - Foto→grade: IA caindo em "personalizado" não cria mais projeto vazio.
  - Edge functions `analisar-referencia` e `ler-desenho` publicadas com mensagem clara de cota.
- **P1 (6 de 19):**
  - Preço por peça **oculto por padrão** na proposta/PDF.
  - Lucro negativo não some em silêncio (mostra aviso; cálculo trata <0 como 0).
  - Telefone do cliente validado (10–13 dígitos; "abc" rejeitado).
  - Trocar de aba de ambiente só FILTRA; não reseta modelo/largura.
  - Material novo não vira padrão (`pickDefaultMaterialId` prefere base de estrutura).
  - Jargões renomeados: "Começar vazio", "Closet sob medida", "Lista de peças", "0/3 projetos grátis".
- **Infra do fundo 6mm:** `catalogStore.pickBackMaterialId` + `FurnitureBuilder.materialForRole`
  já ligam o fundo a uma chapa ≤6mm **se existir no catálogo**. Hoje não existe → fundo
  segue na estrutura (sem mudança de comportamento ainda).

## ▶️ Próximo passo imediato
**Catálogo-base maior + MDF 6mm.** Base atual no banco = 5 materiais, nenhum de 6mm.
1. Inserir materiais-base (`owner_id null`) via `execute_sql`, **idempotente por nome**
   (`where not exists`), incluindo **"MDF Branco TX 6mm"** (≈6mm). Coluna `type` é
   enum/texto `mdf|mdp|t-mdf` — checar o tipo exato antes de inserir e castar se preciso.
2. Espelhar as mesmas linhas em `src/lib/catalogData.ts` (`LOCAL_MATERIALS`) e `supabase/seed.sql`.
3. Com o 6mm no catálogo, o fundo passa a sair em 6mm sozinho (código já pronto).

## ⏳ P1 restante — frente escolhida: Marcenaria e preço
- Alertas de medida inviável + divisória automática (prateleira longa envergando; portas largas demais).
- Ferragem nova entrar na sugestão automática (`src/lib/hardwareSuggest.ts` é por papel/nome — item ambíguo, revalidar intenção).
- Logo da empresa no PDF + campo de upload em Configurações (`src/lib/reportPdf.ts`, `SettingsDialog`, storage).

## ⏳ P1 — outras frentes (pendentes)
- **Facilidade para leigo:** criação em 3 perguntas com "Criar" sempre visível · botão
  "Avançado" (esconde IA de foto, grade, CSV, DXF, calibração, cores avançadas) · menu
  "Vista" no editor (Decoração/Cotas/Leve-Qualidade) · onboarding 3 telas + projeto de exemplo.
- **Gestão:** agenda com hora/semana/mês/editar/concluir/lembrete · financeiro ligado a
  projeto/cliente com parcelas/vencimento · botão despublicar claro · puxar cliente cadastrado
  para a proposta (já há `onPickClient`/`clients` no workspace) · avisar limite de imagens IA
  antes de gerar (encanar `subscription.limits.aiRenderDaily` → ApresentacaoWorkspace →
  AmbienteEditor/RoomEditor → AiRenderPanel).

## ⏳ P2 — polimento
Busca em Projetos/Clientes · menu no card do projeto (duplicar/renomear/excluir/status) ·
excluir cliente + campos separados de endereço/notas · título "Clientes" (hoje "Seus projetos") ·
fotos de modelo fiéis · legenda amarela no corte · preservar hífen no slug · estabilizar preços
de plano (**manter o estilo Hostinger já implementado**, que sobrepõe a sugestão do documento) ·
limite Pro maior (10→30+) · aba Lavanderia · clipping de objetos 3D / placeholder em inglês.

## ⚠️ Ação do dono (fora do código)
A IA de **imagem realista** e a análise por foto dependem da conta **Gemini sair do plano
gratuito** — os logs mostram `429 "limit: 0 / free_tier"` nos modelos de imagem. É preciso
**ativar o faturamento** no Google AI Studio da chave `GEMINI_API_KEY`. Nenhum código conserta
cota de conta externa; o código já mostra a mensagem certa quando falta cota.
