import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Só existe com `DEV_SHOTS_DIR` definido: recebe capturas do 3D (POST em
 * `/__save?name=...`) e grava em disco. Serve para conferir o visual do 3D
 * em tamanho fixo, fora do navegador embutido. Sem a variável, não faz nada.
 */
function devShots(): Plugin {
  const dir = process.env.DEV_SHOTS_DIR
  return {
    name: 'dev-shots',
    apply: 'serve',
    configureServer(server) {
      if (!dir) return
      mkdirSync(dir, { recursive: true })
      server.middlewares.use('/__save', (request, response) => {
        const url = new URL(request.url ?? '', 'http://localhost')
        const name = (url.searchParams.get('name') ?? 'shot').replace(/[^a-zA-Z0-9_-]/g, '')
        const chunks: Buffer[] = []
        request.on('data', (chunk: Buffer) => chunks.push(chunk))
        request.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8')
          const base64 = body.includes(',') ? body.split(',')[1] : body
          writeFileSync(join(dir, `${name}.jpg`), Buffer.from(base64, 'base64'))
          response.end('ok')
        })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), devShots()],
  // O Vite não lê `PORT` sozinho. Quando o preview (ou qualquer ferramenta)
  // atribui uma porta por essa variável, ela é usada de fato; sem ela, vale o
  // padrão e o Vite procura a próxima livre se a 5173 estiver ocupada.
  server: process.env.PORT ? { port: Number(process.env.PORT), strictPort: true } : {},
  // Procura o postcss.config.js (Tailwind) na pasta do projeto, e não na pasta
  // de onde o comando foi disparado: sem isso, subir o servidor por uma
  // ferramenta com outro diretório de trabalho deixa a página sem estilo.
  css: { postcss: fileURLToPath(new URL('.', import.meta.url)) },
})
