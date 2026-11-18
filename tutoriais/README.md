# Vídeos tutoriais (Remotion)

Um vídeo curto por área do sistema, com cursor animado, legenda e narração.

Com o app rodando (`npm run dev` na raiz, porta 5173):

```bash
cd tutoriais
node scripts/capturar.mjs montar      # grava as telas seguindo roteiros/montar.mjs
node scripts/voz.mjs montar           # narração de cada cena
npx remotion render Tutorial ../public/tutoriais/montar.mp4 --props='{"area":"montar"}'
```

- **Voz:** usa o Gemini TTS se houver `GEMINI_API_KEY=` no `.env.local` da raiz (`GEMINI_VOICE` troca a voz, padrão `Kore`). Sem chave, usa o **Piper** (voz neural gratuita, offline); sem Piper, a voz "Maria" do Windows.
- **Instalar o Piper** (uma vez, ~190 MB):
  ```bash
  py -m venv .tts && .tts/Scripts/python -m pip install piper-tts
  mkdir -p .tts/vozes && cd .tts/vozes && ../Scripts/python -m piper.download_voices pt_BR-faber-medium
  ```
  Outras vozes: `pt_BR-cadu-medium`, `pt_BR-jeff-medium` (escolha com `PIPER_VOZ=pt_BR-cadu-medium`).
- **Nova área:** copie `roteiros/montar.mjs` para `roteiros/<area>.mjs`, ajuste falas e alvos, rode os 3 comandos com o novo nome e adicione `video: '/tutoriais/<area>.mp4'` no tópico em `src/components/HelpDialog.tsx`.
- **Ajustar visual/tempo:** `npx remotion studio` abre o editor ao vivo de `src/Tutorial.tsx`.
