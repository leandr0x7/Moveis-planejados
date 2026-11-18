// Gera a narração de cada cena (public/<area>/voz-NN.wav) e grava a duração em cenas.json.
// Voz: Gemini TTS se houver GEMINI_API_KEY (no ambiente ou no .env.local da raiz); senão Piper
// (voz neural offline, em .tts/); senão a voz "Maria" do Windows.
// Uso: node scripts/voz.mjs montar
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const area = process.argv[2] ?? 'montar';
const dir = path.resolve('public', area);
const arquivo = path.join(dir, 'cenas.json');
const dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'));

function chaveGemini() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  try {
    const env = fs.readFileSync(path.resolve('..', '.env.local'), 'utf8');
    return env.match(/^GEMINI_API_KEY=(.+)$/m)?.[1].trim();
  } catch {
    return undefined;
  }
}

/** Cabeçalho WAV para PCM 16-bit mono. */
function wav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** Duração de um WAV lendo o chunk "data" (a voz do Windows põe chunks extras). */
function duracao(buf) {
  const byteRate = buf.readUInt32LE(28);
  let i = 12;
  while (i < buf.length - 8) {
    const id = buf.toString('ascii', i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    if (id === 'data') return size / byteRate;
    i += 8 + size;
  }
  throw new Error('WAV sem chunk data');
}

async function modeloTts(key) {
  if (process.env.GEMINI_TTS_MODEL) return process.env.GEMINI_TTS_MODEL;
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
    headers: { 'x-goog-api-key': key },
  });
  if (!res.ok) throw new Error(`Gemini recusou a chave (HTTP ${res.status})`);
  const nomes = ((await res.json()).models ?? []).map((m) => m.name.replace('models/', ''));
  const tts = nomes.filter((n) => n.includes('tts'));
  const escolhido = tts.find((n) => n.includes('flash')) ?? tts[0];
  if (!escolhido) throw new Error('Nenhum modelo TTS disponível para esta chave');
  return escolhido;
}

async function gemini(key, modelo, texto) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `Narre em português do Brasil, tom amigável e claro de tutorial, ritmo natural: ${texto}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.GEMINI_VOICE ?? 'Kore' } } },
      },
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`TTS HTTP ${res.status}: ${JSON.stringify(json).slice(0, 200)}`);
  const parte = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  if (!parte) throw new Error('TTS sem áudio');
  const rate = Number(parte.inlineData.mimeType.match(/rate=(\d+)/)?.[1] ?? 24000);
  return wav(Buffer.from(parte.inlineData.data, 'base64'), rate);
}

// Piper: voz neural gratuita e offline (instalada em tutoriais/.tts; ver README).
const PIPER = path.resolve('.tts', 'Scripts', 'python.exe');
const PIPER_VOZ = path.resolve('.tts', 'vozes', `${process.env.PIPER_VOZ ?? 'pt_BR-faber-medium'}.onnx`);
const temPiper = fs.existsSync(PIPER) && fs.existsSync(PIPER_VOZ);

function piper(texto, destino) {
  const entrada = `${destino}.txt`;
  fs.writeFileSync(entrada, texto, 'utf8');
  execFileSync(PIPER, ['-m', 'piper', '-m', PIPER_VOZ, '-f', destino, '--length-scale', '1.05', '--sentence-silence', '0.25', '-i', entrada], {
    env: { ...process.env, PYTHONUTF8: '1' },
  });
  fs.rmSync(entrada);
  return fs.readFileSync(destino);
}

function windows(texto, destino) {
  const ps = [
    'Add-Type -AssemblyName System.Speech',
    '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
    "$s.SelectVoice('Microsoft Maria Desktop')",
    '$s.Rate = 1',
    `$s.SetOutputToWaveFile('${destino.replace(/'/g, "''")}')`,
    `$s.Speak('${texto.replace(/'/g, "''")}')`,
    '$s.Dispose()',
  ].join('; ');
  execFileSync('powershell', ['-NoProfile', '-Command', ps]);
  return fs.readFileSync(destino);
}

const key = chaveGemini();
const modelo = key ? await modeloTts(key) : null;
console.log(
  'voz:',
  modelo ? `Gemini ${modelo}` : temPiper ? `Piper ${path.basename(PIPER_VOZ, '.onnx')}` : 'Windows Maria (prévia)',
);

for (const [i, cena] of dados.cenas.entries()) {
  const nome = `voz-${String(i + 1).padStart(2, '0')}.wav`;
  const destino = path.join(dir, nome);
  const audio = modelo
    ? await gemini(key, modelo, cena.fala)
    : temPiper
      ? piper(cena.fala, destino)
      : windows(cena.fala, destino);
  fs.writeFileSync(destino, audio);
  cena.voz = `${area}/${nome}`;
  cena.segundos = Math.round(duracao(audio) * 100) / 100;
  console.log(nome, cena.segundos + 's');
}
dados.vozIA = Boolean(modelo);
fs.writeFileSync(arquivo, JSON.stringify(dados, null, 2));
