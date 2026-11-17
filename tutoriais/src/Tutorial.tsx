import type { CSSProperties } from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

export const FPS = 30;
export const INTRO = 75;
export const OUTRO = 90;

type Caixa = { x: number; y: number; w: number; h: number };
type Ponto = [number, number];

export interface Cena {
  fala: string;
  alvo: Caixa;
  antes: string;
  depois?: string;
  quadros?: string[];
  trajeto?: [Ponto, Ponto];
  voz?: string;
  segundos?: number;
}

export interface Dados {
  titulo: string;
  subtitulo: string;
  proximo?: string;
  cenas: Cena[];
}

// A tela do app ocupa 86% do quadro; a faixa de baixo fica livre para a legenda.
const ESCALA = 0.86;
const TELA = { x: (1920 - 1920 * ESCALA) / 2, y: 36, w: 1920 * ESCALA, h: 1080 * ESCALA };
const FONTE = '"Segoe UI", "Inter", system-ui, sans-serif';
const CHEGADA = 18; // quadros até o cursor chegar no alvo
const CLIQUE = 26;
const ARRASTO_INICIO = 24;
const QUADROS_POR_PRINT = 2;

const centro = (c: Caixa): Ponto => [c.x + c.w / 2, c.y + c.h / 2];

export function duracaoCena(cena: Cena): number {
  const voz = Math.ceil(((cena.segundos ?? 4) + 0.7) * FPS);
  const arrasto = cena.quadros ? ARRASTO_INICIO + cena.quadros.length * QUADROS_POR_PRINT + 20 : 0;
  return Math.max(voz, arrasto, 60);
}

export function Tutorial({ dados }: { area: string; dados: Dados | null }) {
  if (!dados) return null;
  let inicio = INTRO;
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(135deg, #0f172a, #1e293b)', fontFamily: FONTE }}>
      <Sequence durationInFrames={INTRO}>
        <Abertura titulo={dados.titulo} subtitulo={dados.subtitulo} />
      </Sequence>
      {dados.cenas.map((cena, i) => {
        const duracao = duracaoCena(cena);
        const de = i === 0 ? ([1920 * 0.6, 1080 * 0.6] as Ponto) : centro(dados.cenas[i - 1].alvo);
        const el = (
          <Sequence key={i} from={inicio} durationInFrames={duracao}>
            <CenaVideo cena={cena} cursorDe={de} passo={i + 1} total={dados.cenas.length} titulo={dados.titulo} />
          </Sequence>
        );
        inicio += duracao;
        return el;
      })}
      <Sequence from={inicio} durationInFrames={OUTRO}>
        <Encerramento proximo={dados.proximo} />
      </Sequence>
    </AbsoluteFill>
  );
}

function Logo({ tamanho }: { tamanho: number }) {
  return (
    <div
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho * 0.22,
        background: '#fff',
        color: '#0f172a',
        fontWeight: 800,
        fontSize: tamanho * 0.4,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      MP
    </div>
  );
}

function Abertura({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entra = spring({ frame, fps, config: { damping: 18 } });
  const sai = interpolate(frame, [INTRO - 12, INTRO], [1, 0], { extrapolateLeft: 'clamp' });
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: sai, color: '#fff' }}>
      <div style={{ transform: `scale(${0.8 + entra * 0.2})`, opacity: entra, textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 20, alignItems: 'center', marginBottom: 40 }}>
          <Logo tamanho={84} />
          <span style={{ fontSize: 40, fontWeight: 600, color: '#cbd5e1' }}>Móveis Planejados · Tutorial</span>
        </div>
        <div style={{ fontSize: 112, fontWeight: 800, letterSpacing: -2 }}>{titulo}</div>
        <div style={{ fontSize: 44, color: '#94a3b8', marginTop: 16 }}>{subtitulo}</div>
      </div>
    </AbsoluteFill>
  );
}

function Encerramento({ proximo }: { proximo?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entra = spring({ frame, fps, config: { damping: 18 } });
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', color: '#fff', textAlign: 'center' }}>
      <div style={{ opacity: entra, transform: `translateY(${(1 - entra) * 40}px)` }}>
        <div style={{ fontSize: 120, fontWeight: 800 }}>Pronto!</div>
        {proximo ? (
          <div style={{ fontSize: 48, color: '#94a3b8', marginTop: 20 }}>
            Próximo vídeo: <span style={{ color: '#fff', fontWeight: 700 }}>{proximo}</span>
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 16, alignItems: 'center', marginTop: 70 }}>
          <Logo tamanho={56} />
          <span style={{ fontSize: 32, color: '#cbd5e1' }}>Móveis Planejados</span>
        </div>
      </div>
    </AbsoluteFill>
  );
}

function CenaVideo({
  cena,
  cursorDe,
  passo,
  total,
  titulo,
}: {
  cena: Cena;
  cursorDe: Ponto;
  passo: number;
  total: number;
  titulo: string;
}) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const alvo = centro(cena.alvo);
  const arrasta = Boolean(cena.quadros?.length);

  // Cursor: vai do alvo anterior até o atual; no arrasto, segue o trajeto gravado.
  const chegada = spring({ frame, fps, durationInFrames: CHEGADA, config: { damping: 200 } });
  let cursor: Ponto = [
    cursorDe[0] + (alvo[0] - cursorDe[0]) * chegada,
    cursorDe[1] + (alvo[1] - cursorDe[1]) * chegada,
  ];
  let print = cena.antes;
  if (arrasta && cena.quadros && cena.trajeto) {
    const n = cena.quadros.length;
    const q = Math.floor((frame - ARRASTO_INICIO) / QUADROS_POR_PRINT);
    if (q >= 0) print = cena.quadros[Math.min(q, n - 1)];
    const t = interpolate(frame, [ARRASTO_INICIO, ARRASTO_INICIO + n * QUADROS_POR_PRINT], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    const [p0, p1] = cena.trajeto;
    const inicioArrasto: Ponto = frame < ARRASTO_INICIO ? cursor : p0;
    if (frame >= ARRASTO_INICIO - 6) {
      const ida = interpolate(frame, [ARRASTO_INICIO - 6, ARRASTO_INICIO], [0, 1], { extrapolateRight: 'clamp' });
      cursor = frame < ARRASTO_INICIO
        ? [cursor[0] + (p0[0] - cursor[0]) * ida, cursor[1] + (p0[1] - cursor[1]) * ida]
        : [inicioArrasto[0] + (p1[0] - p0[0]) * t, inicioArrasto[1] + (p1[1] - p0[1]) * t];
    }
  }

  // Zoom suave em direção ao alvo, voltando ao normal no fim da cena.
  const zoom = interpolate(frame, [0, 30, durationInFrames - 14, durationInFrames], [1, 1.12, 1.12, 1], {
    easing: Easing.inOut(Easing.cubic),
    extrapolateRight: 'clamp',
  });
  const troca = cena.depois ? interpolate(frame, [CLIQUE + 2, CLIQUE + 5], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0;
  const clique = cena.depois ? interpolate(frame, [CLIQUE, CLIQUE + 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0;
  const realce = interpolate(frame, [CHEGADA - 4, CHEGADA + 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const pressionado = (cena.depois && frame >= CLIQUE && frame < CLIQUE + 5) || (arrasta && frame >= ARRASTO_INICIO);

  const s = (v: number) => v * ESCALA;
  const pad = 10;
  const camada: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' };

  return (
    <AbsoluteFill>
      {cena.voz ? <Audio src={staticFile(cena.voz)} /> : null}

      <div
        style={{
          position: 'absolute',
          left: TELA.x,
          top: TELA.y,
          width: TELA.w,
          height: TELA.h,
          borderRadius: 18,
          overflow: 'hidden',
          boxShadow: '0 30px 80px rgba(0,0,0,0.45)',
          background: '#fff',
        }}
      >
        <div
          style={{
            ...camada,
            transform: `scale(${zoom})`,
            transformOrigin: `${s(alvo[0])}px ${s(alvo[1])}px`,
          }}
        >
          <Img src={staticFile(print)} style={camada} />
          {cena.depois ? <Img src={staticFile(cena.depois)} style={{ ...camada, opacity: troca }} /> : null}

          <div
            style={{
              position: 'absolute',
              left: s(cena.alvo.x) - pad,
              top: s(cena.alvo.y) - pad,
              width: s(cena.alvo.w) + pad * 2,
              height: s(cena.alvo.h) + pad * 2,
              border: '4px solid #f59e0b',
              borderRadius: 14,
              boxShadow: '0 0 0 9999px rgba(15,23,42,0.18)',
              opacity: realce * (arrasta ? 0.6 : 1) * (1 - troca * 0.6),
            }}
          />

          {clique > 0 && clique < 1 ? (
            <div
              style={{
                position: 'absolute',
                left: s(cursor[0]) - 50 * clique,
                top: s(cursor[1]) - 50 * clique,
                width: 100 * clique,
                height: 100 * clique,
                borderRadius: '50%',
                border: '5px solid #f59e0b',
                opacity: 1 - clique,
              }}
            />
          ) : null}

          <Cursor x={s(cursor[0])} y={s(cursor[1])} pressionado={Boolean(pressionado)} />
        </div>
      </div>

      <Legenda texto={cena.fala} segundos={cena.segundos ?? 4} />

      <div
        style={{
          position: 'absolute',
          left: TELA.x,
          bottom: 22,
          fontSize: 24,
          color: '#94a3b8',
          fontWeight: 600,
        }}
      >
        {titulo} · {passo}/{total}
      </div>
      <div style={{ position: 'absolute', left: 0, bottom: 0, height: 6, width: `${(passo / total) * 100}%`, background: '#f59e0b' }} />
    </AbsoluteFill>
  );
}

function Cursor({ x, y, pressionado }: { x: number; y: number; pressionado: boolean }) {
  return (
    <svg
      width={44}
      height={44}
      viewBox="0 0 24 24"
      style={{ position: 'absolute', left: x - 6, top: y - 3, transform: `scale(${pressionado ? 0.85 : 1})`, filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.4))' }}
    >
      <path d="M5 2l14 11.5-6.2.8 3.6 7.2-2.8 1.4-3.6-7.3L5 20z" fill="#fff" stroke="#0f172a" strokeWidth={1.4} strokeLinejoin="round" />
    </svg>
  );
}

/** Legenda em blocos de poucas palavras, no ritmo da fala (proporcional ao tamanho do texto). */
function Legenda({ texto, segundos }: { texto: string; segundos: number }) {
  const frame = useCurrentFrame();
  const palavras = texto.split(' ');
  const blocos: string[] = [];
  for (let i = 0; i < palavras.length; i += 8) blocos.push(palavras.slice(i, i + 8).join(' '));
  const totalChars = texto.length;
  let acumulado = 0;
  const t = frame / FPS / segundos;
  const atual =
    blocos.find((bloco) => {
      acumulado += bloco.length + 1;
      return t <= acumulado / totalChars;
    }) ?? blocos[blocos.length - 1];
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 34,
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          maxWidth: 1100,
          fontSize: 40,
          fontWeight: 600,
          color: '#fff',
          textAlign: 'center',
          lineHeight: 1.25,
        }}
      >
        {atual}
      </div>
    </div>
  );
}
