// Grava as telas de um tutorial: abre o app (npm run dev na raiz), segue o roteiro
// e salva prints 1920x1080 + a posição de cada alvo em public/<area>/cenas.json.
// Uso: node scripts/capturar.mjs montar [http://localhost:5173]
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const area = process.argv[2] ?? 'montar';
const url = process.argv[3] ?? 'http://localhost:5173/';
const roteiro = await import(`../roteiros/${area}.mjs`);
const outDir = path.resolve('public', area);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const SCALE = 1.5; // 1280x720 CSS -> 1920x1080 px
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  defaultViewport: { width: 1280, height: 720, deviceScaleFactor: SCALE },
  args: ['--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const page = await browser.newPage();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Caixa (px CSS) do alvo: "texto:..." = menor elemento visível com esse texto; senão seletor CSS. */
async function caixa(alvo) {
  const box = await page.evaluate((alvo) => {
    let el = null;
    if (alvo.startsWith('texto:')) {
      const texto = alvo.slice(6).trim();
      const visiveis = [...document.querySelectorAll('body *')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      const norm = (e) => (e.innerText ?? '').replace(/\s+/g, ' ').trim();
      const area = (e) => e.getBoundingClientRect().width * e.getBoundingClientRect().height;
      const exatos = visiveis.filter((e) => norm(e) === texto);
      const parciais = visiveis.filter((e) => norm(e).includes(texto));
      el = exatos[0] ?? parciais.sort((a, b) => area(a) - area(b))[0] ?? null;
      // Clica no botão/link que contém o texto, não só no <span>.
      el = el?.closest('button, a, label, [role=tab]') ?? el;
    } else {
      el = document.querySelector(alvo);
    }
    if (!el) return null;
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, alvo);
  if (!box) {
    await page.screenshot({ path: path.join(outDir, 'erro.png') });
    throw new Error(`alvo não encontrado: ${alvo} (tela em public/${area}/erro.png)`);
  }
  return box;
}

const centro = (b) => [b.x + b.w / 2, b.y + b.h / 2];
const px = (b) => ({ x: b.x * SCALE, y: b.y * SCALE, w: b.w * SCALE, h: b.h * SCALE });

async function executar(passo) {
  if (passo.clicar) await page.mouse.click(...centro(await caixa(passo.clicar)));
  if (passo.digitar) await page.locator(passo.digitar[0]).fill(passo.digitar[1]);
  await wait(passo.esperar ?? 300);
}

await page.goto(url, { waitUntil: 'networkidle0' });
for (const passo of roteiro.inicio) await executar(passo);

const saida = [];
for (const [i, cena] of roteiro.cenas.entries()) {
  for (const passo of cena.preparar ?? []) await executar(passo);
  const nome = String(i + 1).padStart(2, '0');
  const box = await caixa(cena.alvo);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: path.join(outDir, `${nome}-a.png`) });
  const registro = { fala: cena.fala, alvo: px(box), antes: `${area}/${nome}-a.png` };

  if (cena.clicar) {
    await page.mouse.click(...centro(box));
    await page.mouse.move(0, 0);
    await wait(cena.esperar ?? 800);
    await page.screenshot({ path: path.join(outDir, `${nome}-b.png`) });
    registro.depois = `${area}/${nome}-b.png`;
  }

  if (cena.arrastar) {
    const { de, ate, quadros } = cena.arrastar;
    const p0 = [box.x + box.w * de[0], box.y + box.h * de[1]];
    const p1 = [box.x + box.w * ate[0], box.y + box.h * ate[1]];
    registro.quadros = [];
    registro.trajeto = [p0, p1].map(([x, y]) => [x * SCALE, y * SCALE]);
    await page.mouse.move(...p0);
    await page.mouse.down();
    for (let q = 1; q <= quadros; q++) {
      const t = q / quadros;
      await page.mouse.move(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t);
      await wait(60);
      const arquivo = `${nome}-q${String(q).padStart(2, '0')}.png`;
      await page.screenshot({ path: path.join(outDir, arquivo) });
      registro.quadros.push(`${area}/${arquivo}`);
    }
    await page.mouse.up();
  }

  saida.push(registro);
  console.log('ok', nome, cena.alvo);
}

fs.writeFileSync(
  path.join(outDir, 'cenas.json'),
  JSON.stringify({ titulo: roteiro.titulo, subtitulo: roteiro.subtitulo, proximo: roteiro.proximo, cenas: saida }, null, 2),
);
await browser.close();
console.log('fim', saida.length, 'cenas em', outDir);
