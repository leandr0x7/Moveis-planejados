/**
 * Objetos extras do cenário, descritos como listas de peças (caixas e
 * cilindros) em vez de um componente por objeto. Mesmo visual dos modelos
 * principais (quinas arredondadas, materiais em cache), mas cada objeto novo
 * custa poucas linhas de dado.
 *
 * Caixa:    ['b', largura, altura, profundidade, x, y, z, cor, aspereza?, metal?]
 * Cilindro: ['c', raio, altura, x, y, z, cor, raioBase?, aspereza?, metal?]
 * `y` é a altura da BASE da peça; medidas em metros, centro na pegada.
 */
import type { ReactElement } from 'react';
import type { RoomAssetId } from '../../types';
import { Box, Cylinder } from './RoomPrimitives';

type Part =
  | ['b', number, number, number, number, number, number, string, number?, number?]
  | ['c', number, number, number, number, number, string, number?, number?, number?];

const WOOD = '#b08558';
const WOOD_D = '#6d4b31';
const WOOD_L = '#d2b48c';
const WHITE = '#f3f2ee';
const CERA = '#f7f7f5';
const STEEL = '#c9cdd1';
const BLACK = '#232427';
const FAB = '#a39c90';
const FAB_D = '#8a8378';
const GREEN = '#5f8a5a';
const MIRROR = '#cfd8dc';
const TERRA = '#b8694d';
const NAVY = '#3d4a63';

const b = (
  w: number, h: number, d: number, x: number, y: number, z: number, c: string, r?: number, m?: number,
): Part => ['b', w, h, d, x, y, z, c, r, m];
const c = (
  r: number, h: number, x: number, y: number, z: number, col: string, rb?: number, rough?: number, m?: number,
): Part => ['c', r, h, x, y, z, col, rb, rough, m];

/** Quatro pés cilíndricos nos cantos. */
const legs = (w: number, d: number, h: number, col = WOOD_D, r = 0.02): Part[] =>
  [-1, 1].flatMap((sx) => [-1, 1].map((sz) => c(r, h, (sx * (w - 0.1)) / 2, 0, (sz * (d - 0.1)) / 2, col, r * 0.7)));

/** Corpo de armário com portas: caixa + linhas de porta + puxadores. */
const cabinet = (w: number, h: number, d: number, y: number, body: string, doors: number): Part[] => [
  b(w, h, d, 0, y, 0, body, 0.6),
  ...Array.from({ length: doors }, (_, i) => {
    const x = -w / 2 + (w / doors) * (i + 0.5);
    return [
      ...(i === 0 ? [] : [b(0.006, h - 0.06, 0.01, -w / 2 + (w / doors) * i, y + 0.03, d / 2 + 0.002, '#3a2a1c')]),
      b(0.012, 0.2 > h * 0.5 ? h * 0.4 : 0.2, 0.02, x + (w / doors) * 0.38, y + h * 0.4, d / 2 + 0.012, STEEL, 0.3, 0.9),
    ];
  }).flat(),
];

const bed = (w: number, l: number, matH: number, headH: number): Part[] => [
  b(w + 0.1, 0.2, l + 0.05, 0, 0.1, 0, WOOD_D, 0.6),
  b(w, matH, l - 0.05, 0, 0.3, 0.02, '#ece8e0', 0.95),
  b(w + 0.02, 0.04, l * 0.6, 0, 0.3 + matH, l * 0.17, NAVY, 0.95),
  b(w + 0.1, headH, 0.08, 0, 0.1, -l / 2 - 0.02, WOOD_D, 0.6),
  b(w * 0.4, 0.12, 0.4, -w * 0.24, 0.3 + matH, -l * 0.36, '#ffffff', 0.95),
  b(w * 0.4, 0.12, 0.4, w * 0.24, 0.3 + matH, -l * 0.36, '#ffffff', 0.95),
];

const sofa2: Part[] = [
  b(1.5, 0.16, 0.85, 0, 0.13, 0, FAB_D, 0.9),
  b(0.68, 0.2, 0.62, -0.36, 0.29, 0.1, FAB, 0.95),
  b(0.68, 0.2, 0.62, 0.36, 0.29, 0.1, FAB, 0.95),
  b(1.5, 0.42, 0.14, 0, 0.29, -0.36, FAB_D, 0.95),
  b(0.16, 0.34, 0.85, -0.67, 0.29, 0, FAB_D, 0.95),
  b(0.16, 0.34, 0.85, 0.67, 0.29, 0, FAB_D, 0.95),
  ...legs(1.5, 0.85, 0.13),
];

const toilet: Part[] = [
  b(0.38, 0.4, 0.2, 0, 0.4, -0.25, CERA, 0.2),
  b(0.36, 0.05, 0.4, 0, 0.36, 0.05, CERA, 0.2),
  c(0.16, 0.36, 0, 0, 0.05, CERA, 0.1, 0.2),
  b(0.04, 0.02, 0.04, 0.1, 0.8, -0.25, STEEL, 0.2, 0.9),
];

const CORE_PARTS: Partial<Record<RoomAssetId, Part[]>> = {
  // --- Sala de estar ---
  sofa_2: sofa2,
  chaise: [...sofa2.slice(0, 6), b(0.5, 0.36, 0.7, 0.55, 0.13, 0.4, FAB_D, 0.9)],
  puff: [c(0.24, 0.36, 0, 0.04, 0, FAB, 0.23, 0.95), c(0.22, 0.05, 0, 0, 0, WOOD_D)],
  estante: [
    b(0.9, 2, 0.03, 0, 0, -0.16, WOOD_D, 0.6),
    b(0.03, 2, 0.35, -0.435, 0, 0, WOOD, 0.6),
    b(0.03, 2, 0.35, 0.435, 0, 0, WOOD, 0.6),
    ...[0, 0.45, 0.9, 1.35, 1.8, 1.97].map((y) => b(0.9, 0.03, 0.35, 0, y, 0, WOOD, 0.6)),
    b(0.3, 0.3, 0.22, -0.2, 0.48, 0, TERRA, 0.8),
    b(0.25, 0.28, 0.2, 0.15, 0.93, 0, NAVY, 0.8),
    c(0.07, 0.25, 0.25, 1.38, 0, GREEN, 0.06, 0.8),
  ],
  mesa_lateral: [c(0.22, 0.03, 0, 0.52, 0, WOOD, 0.22, 0.5), c(0.02, 0.52, 0, 0, 0, BLACK, 0.02, 0.4, 0.6), c(0.16, 0.03, 0, 0, 0, BLACK, 0.16, 0.4, 0.6)],
  aparador: [...cabinet(1.5, 0.62, 0.4, 0.2, WOOD, 3), ...legs(1.5, 0.4, 0.2), b(1.5, 0.03, 0.4, 0, 0.82, 0, WOOD_L, 0.5)],
  vaso_chao: [c(0.16, 0.5, 0, 0, 0, '#d9d2c3', 0.11, 0.6), c(0.02, 0.3, 0, 0.5, 0, WOOD_D, 0.02), c(0.05, 0.3, 0, 0.5, 0, GREEN, 0.16, 0.9)],
  banco_bau: [b(1, 0.4, 0.4, 0, 0.03, 0, WOOD, 0.6), b(1.02, 0.05, 0.42, 0, 0.41, 0, FAB, 0.95), ...legs(1, 0.4, 0.03)],
  // --- Sala de jantar ---
  mesa_redonda: [c(0.55, 0.04, 0, 0.72, 0, WOOD_L, 0.55, 0.5), c(0.08, 0.72, 0, 0, 0, WOOD_D, 0.08), c(0.3, 0.03, 0, 0, 0, WOOD_D, 0.3)],
  buffet: [...cabinet(1.6, 0.66, 0.45, 0.2, WOOD_D, 4), ...legs(1.6, 0.45, 0.2), b(1.62, 0.04, 0.47, 0, 0.86, 0, WOOD, 0.5)],
  cristaleira: [
    ...cabinet(1, 0.7, 0.4, 0, WOOD_D, 2),
    b(1, 1.2, 0.4, 0, 0.7, 0, '#9db4bf', 0.1),
    b(0.96, 0.02, 0.36, 0, 1.2, 0, WOOD_D, 0.6),
    b(1.02, 0.04, 0.42, 0, 1.9, 0, WOOD, 0.6),
  ],
  carrinho_bar: [b(0.7, 0.03, 0.45, 0, 0.3, 0, WOOD, 0.5), b(0.7, 0.03, 0.45, 0, 0.75, 0, WOOD, 0.5), ...legs(0.7, 0.45, 0.78, STEEL, 0.012), c(0.03, 0.26, -0.15, 0.78, 0, '#5e7f4f', 0.04, 0.2), c(0.03, 0.22, 0.05, 0.78, 0, '#a3572d', 0.04, 0.2)],
  banqueta: [c(0.17, 0.05, 0, 0.65, 0, FAB, 0.17, 0.9), ...[-0.12, 0.12].flatMap((x) => [-0.12, 0.12].map((z) => c(0.014, 0.65, x, 0, z, BLACK, 0.01, 0.4, 0.6))), c(0.14, 0.015, 0, 0.25, 0, BLACK, 0.14, 0.4, 0.6)],
  cadeira_estofada: [b(0.48, 0.08, 0.5, 0, 0.42, 0, FAB, 0.95), b(0.46, 0.5, 0.06, 0, 0.5, -0.22, FAB, 0.95), ...legs(0.48, 0.5, 0.42, WOOD_D, 0.02)],
  // --- Cozinha ---
  ilha: [b(1.5, 0.86, 0.8, 0, 0, 0, WOOD_D, 0.6), b(1.56, 0.04, 0.86, 0, 0.86, 0, '#e9e6df', 0.25), ...[-0.5, 0, 0.5].map((x) => b(0.012, 0.2, 0.02, x + 0.2, 0.62, 0.41, STEEL, 0.3, 0.9))],
  armario_aereo: [...cabinet(1.2, 0.7, 0.35, 0, WHITE, 3)],
  coifa: [b(0.6, 0.06, 0.5, 0, 0, 0, STEEL, 0.3, 0.8), b(0.3, 0.7, 0.3, 0, 0.06, -0.08, STEEL, 0.3, 0.8)],
  lava_loucas: [b(0.6, 0.85, 0.6, 0, 0, 0, STEEL, 0.35, 0.7), b(0.5, 0.05, 0.02, 0, 0.75, 0.31, BLACK, 0.4), b(0.4, 0.4, 0.02, 0, 0.15, 0.31, '#3a3d41', 0.2)],
  maquina_lavar: [b(0.6, 0.85, 0.65, 0, 0, 0, WHITE, 0.35), b(0.36, 0.36, 0.02, 0, 0.22, 0.325, '#4a5561', 0.1), b(0.5, 0.06, 0.02, 0, 0.78, 0.33, '#cfd4d8', 0.4)],
  freezer: [b(0.9, 0.85, 0.65, 0, 0, 0, WHITE, 0.35), b(0.9, 0.03, 0.66, 0, 0.85, 0, '#e1e3e5', 0.3), b(0.2, 0.02, 0.03, 0, 0.72, 0.335, STEEL, 0.3, 0.9)],
  lixeira: [c(0.14, 0.55, 0, 0, 0, STEEL, 0.12, 0.3, 0.8), c(0.145, 0.05, 0, 0.55, 0, BLACK, 0.145, 0.4)],
  armario_baixo: [...cabinet(1.2, 0.8, 0.6, 0.1, WOOD_D, 3), b(1.2, 0.1, 0.55, 0, 0, 0, BLACK, 0.7), b(1.24, 0.04, 0.64, 0, 0.9, 0, '#e9e6df', 0.25)],
  torre_forno: [b(0.6, 2.1, 0.6, 0, 0, 0, WHITE, 0.55), b(0.5, 0.45, 0.02, 0, 0.9, 0.31, BLACK, 0.2), b(0.4, 0.02, 0.03, 0, 1.4, 0.32, STEEL, 0.3, 0.9), b(0.5, 0.35, 0.02, 0, 1.5, 0.31, '#2b2e33', 0.25)],
  // --- Quarto ---
  cama_solteiro: bed(0.9, 2, 0.2, 0.9),
  beliche: [
    ...bed(0.9, 2, 0.2, 0.9),
    b(0.9, 0.2, 1.95, 0, 1.05, 0.02, '#ece8e0', 0.95),
    b(0.9, 0.04, 1.95, 0, 0.98, 0.02, WOOD_D, 0.6),
    ...[[-0.45, -0.98], [0.45, -0.98], [-0.45, 0.98], [0.45, 0.98]].map(([x, z]) => b(0.06, 1.65, 0.06, x, 0, z, WOOD_D, 0.6)),
    b(0.03, 0.3, 1.2, -0.44, 1.25, 0.3, WOOD, 0.6),
  ],
  comoda: [...cabinet(1, 0.75, 0.45, 0.15, WOOD, 1), ...[0.25, 0.45, 0.65].map((y) => b(0.9, 0.006, 0.01, 0, y, 0.23, '#3a2a1c')), ...legs(1, 0.45, 0.15, WOOD_D)],
  banco_cama: [b(1.4, 0.12, 0.4, 0, 0.3, 0, FAB, 0.95), ...legs(1.4, 0.4, 0.3, BLACK, 0.015)],
  penteadeira: [b(1, 0.04, 0.45, 0, 0.74, 0, WOOD_L, 0.5), b(0.04, 0.74, 0.45, -0.48, 0, 0, WOOD, 0.6), b(0.04, 0.74, 0.45, 0.48, 0, 0, WOOD, 0.6), b(0.7, 0.7, 0.02, 0, 0.9, -0.2, MIRROR, 0.08, 0.9), b(0.74, 0.74, 0.015, 0, 0.88, -0.215, WOOD_D, 0.5)],
  berco: [b(0.7, 0.05, 1.3, 0, 0.3, 0, WOOD_L, 0.5), b(0.66, 0.1, 1.24, 0, 0.35, 0, '#fdf6e9', 0.95), ...[-0.33, 0.33].flatMap((x) => Array.from({ length: 9 }, (_, i) => b(0.02, 0.5, 0.02, x, 0.4, -0.58 + i * 0.145, WOOD_L, 0.5))), b(0.7, 0.9, 0.04, 0, 0, -0.63, WOOD_L, 0.5), b(0.7, 0.9, 0.04, 0, 0, 0.63, WOOD_L, 0.5)],
  cabideiro: [c(0.02, 1.75, 0, 0, 0, WOOD_D, 0.02), c(0.2, 0.03, 0, 0, 0, WOOD_D, 0.2), ...[0, 1.57, 3.14, 4.7].map((a) => b(0.02, 0.02, 0.14, Math.sin(a) * 0.09, 1.65, Math.cos(a) * 0.09, WOOD, 0.5, 0)), b(0.35, 0.5, 0.06, 0.1, 1.1, 0.1, NAVY, 0.9)],
  espelho_corpo: [b(0.5, 1.6, 0.03, 0, 0, 0, WOOD_D, 0.5), b(0.44, 1.54, 0.008, 0, 0.03, 0.02, MIRROR, 0.05, 0.9)],
  // --- Escritório ---
  arquivo: [b(0.45, 0.7, 0.55, 0, 0, 0, '#8f979f', 0.4, 0.5), ...[0.05, 0.28, 0.5].map((y) => b(0.4, 0.2, 0.01, 0, y, 0.28, '#a4acb3', 0.4, 0.5)), ...[0.13, 0.36, 0.58].map((y) => b(0.12, 0.02, 0.02, 0, y, 0.29, STEEL, 0.3, 0.9))],
  mesa_l: [b(1.8, 0.04, 0.7, 0, 0.71, -0.4, WOOD_L, 0.5), b(0.7, 0.04, 0.8, -0.55, 0.71, 0.35, WOOD_L, 0.5), c(0.02, 0.71, -0.85, 0, -0.7, BLACK), c(0.02, 0.71, 0.85, 0, -0.7, BLACK), c(0.02, 0.71, -0.85, 0, 0.7, BLACK), c(0.02, 0.71, -0.25, 0, 0.7, BLACK), b(0.24, 0.16, 0.02, 0.3, 0.75, -0.55, BLACK, 0.3), b(0.5, 0.02, 0.2, 0.3, 0.75, -0.3, '#2b2e33', 0.4)],
  lousa: [b(1.2, 0.9, 0.03, 0, 0, 0, '#e8e8e6', 0.2), b(1.24, 0.94, 0.02, 0, -0.02, -0.005, STEEL, 0.4, 0.8)],
  mesa_reuniao: [b(2, 0.05, 1, 0, 0.71, 0, WOOD_L, 0.45), b(0.08, 0.71, 0.7, -0.8, 0, 0, BLACK, 0.5), b(0.08, 0.71, 0.7, 0.8, 0, 0, BLACK, 0.5)],
  cadeira_visita: [b(0.5, 0.06, 0.5, 0, 0.45, 0, FAB_D, 0.9), b(0.48, 0.42, 0.05, 0, 0.5, -0.22, FAB_D, 0.9), ...legs(0.5, 0.5, 0.45, BLACK, 0.014)],
  armario_alto: [...cabinet(0.9, 1.8, 0.45, 0, WHITE, 2), b(0.9, 0.02, 0.45, 0, 1.8, 0, WHITE, 0.6)],
  // --- Banheiro ---
  vaso_sanitario: toilet,
  pia_pedestal: [c(0.07, 0.72, 0, 0, -0.05, CERA, 0.09, 0.2), b(0.5, 0.13, 0.4, 0, 0.72, 0, CERA, 0.2), b(0.36, 0.02, 0.24, 0, 0.84, 0.02, '#e6e8ea', 0.15), c(0.014, 0.08, 0, 0.85, -0.14, STEEL, 0.014, 0.2, 0.95)],
  gabinete_banheiro: [b(0.8, 0.62, 0.48, 0, 0.16, 0, WOOD, 0.55), b(0.8, 0.04, 0.48, 0, 0.78, 0, '#e9e6df', 0.25), b(0.42, 0.1, 0.3, 0, 0.82, 0.02, CERA, 0.15), c(0.014, 0.08, 0, 0.86, -0.15, STEEL, 0.014, 0.2, 0.95), b(0.006, 0.55, 0.01, 0, 0.19, 0.245, '#3a2a1c'), b(0.02, 0.14, 0.02, 0.06, 0.4, 0.255, STEEL, 0.3, 0.9), b(0.02, 0.14, 0.02, -0.06, 0.4, 0.255, STEEL, 0.3, 0.9)],
  box_chuveiro: [b(0.9, 0.04, 0.9, 0, 0, 0, '#dcdedf', 0.6), b(0.02, 2, 0.9, -0.44, 0.04, 0, '#dfeef4', 0.05), b(0.9, 2, 0.02, 0, 0.04, 0.44, '#dfeef4', 0.05), b(0.9, 0.03, 0.03, 0, 2.02, 0.44, STEEL, 0.3, 0.9), c(0.02, 0.4, 0.4, 1.6, -0.42, STEEL, 0.02, 0.2, 0.95), c(0.1, 0.02, 0.4, 2, -0.3, STEEL, 0.1, 0.2, 0.95)],
  banheira: [b(1.7, 0.05, 0.75, 0, 0, 0, CERA, 0.2), b(1.7, 0.58, 0.08, 0, 0, -0.335, CERA, 0.2), b(1.7, 0.58, 0.08, 0, 0, 0.335, CERA, 0.2), b(0.08, 0.58, 0.75, -0.81, 0, 0, CERA, 0.2), b(0.08, 0.58, 0.75, 0.81, 0, 0, CERA, 0.2), b(1.54, 0.02, 0.6, 0, 0.36, 0, '#bfe3ee', 0.1), c(0.014, 0.1, 0.7, 0.58, -0.32, STEEL, 0.014, 0.2, 0.95)],
  espelho_banheiro: [b(0.7, 0.9, 0.03, 0, 0, 0, WHITE, 0.4), b(0.66, 0.86, 0.008, 0, 0.02, 0.02, MIRROR, 0.05, 0.9)],
  toalheiro: [b(0.6, 0.02, 0.06, 0, 0.75, 0, STEEL, 0.3, 0.9), b(0.5, 0.7, 0.03, 0, 0.05, 0.03, '#f4efe4', 0.95), b(0.5, 0.35, 0.03, 0, 0.4, 0.06, '#7fa3b8', 0.95)],
  cesto_roupa: [c(0.17, 0.6, 0, 0, 0, '#c8a97a', 0.15, 0.9), c(0.18, 0.04, 0, 0.6, 0, '#a98a5c', 0.18, 0.9)],
  armario_espelheira: [b(0.6, 0.7, 0.15, 0, 0, 0, WHITE, 0.5), b(0.56, 0.66, 0.01, 0, 0.02, 0.08, MIRROR, 0.05, 0.9)],
  tapete_banheiro: [b(0.6, 0.015, 0.4, 0, 0, 0, '#7fa3b8', 1)],
  bide: [b(0.36, 0.06, 0.5, 0, 0.36, 0.05, CERA, 0.2), b(0.34, 0.36, 0.5, 0, 0, 0.05, CERA, 0.2), c(0.014, 0.06, 0, 0.42, -0.2, STEEL, 0.014, 0.2, 0.95)],
  // --- Decoração ---
  vaso_decorativo: [c(0.13, 0.4, 0, 0, 0, TERRA, 0.08, 0.7), c(0.03, 0.25, 0, 0.4, 0, GREEN, 0.1, 0.9)],
  relogio: [b(0.5, 0.5, 0.03, 0, 0, 0, WHITE, 0.4), b(0.02, 0.18, 0.012, 0, 0.25, 0.03, BLACK), b(0.14, 0.02, 0.012, 0.07, 0.25, 0.03, BLACK)],
  prateleira: [b(1, 0.035, 0.25, 0, 0, 0, WOOD, 0.55), b(0.2, 0.3, 0.05, -0.2, 0.035, 0, NAVY, 0.85), c(0.06, 0.16, 0.25, 0.035, 0, TERRA, 0.05, 0.8)],
  ar_condicionado: [b(0.9, 0.3, 0.25, 0, 0, 0, '#f2f2f2', 0.4), b(0.84, 0.02, 0.02, 0, 0.04, 0.13, '#c8c8c8', 0.4)],
  ventilador: [c(0.2, 0.04, 0, 0, 0, BLACK, 0.2, 0.4), c(0.02, 1.05, 0, 0.04, 0, BLACK, 0.02, 0.4), b(0.42, 0.42, 0.07, 0, 0.98, 0, '#d9dcdf', 0.3, 0.4), b(0.34, 0.34, 0.02, 0, 1.02, 0.04, '#9aa0a6', 0.4, 0.6)],
  escultura: [c(0.1, 0.1, 0, 0, 0, BLACK, 0.12, 0.5), c(0.05, 0.4, 0, 0.1, 0, '#c9a24a', 0.09, 0.3, 0.9)],
  planta_pequena: [c(0.11, 0.2, 0, 0, 0, TERRA, 0.08, 0.7), c(0.04, 0.3, 0, 0.2, 0, GREEN, 0.16, 0.9)],
};

export const EXTRA_MODELS: Partial<Record<RoomAssetId, () => ReactElement>> = Object.fromEntries(
  Object.entries(CORE_PARTS).map(([id, parts]) => [
    id,
    () => (
      <>
        {parts.map((p, i) =>
          p[0] === 'b' ? (
            <Box key={i} size={[p[1], p[2], p[3]]} position={[p[4], p[5], p[6]]} color={p[7]} rough={p[8] ?? 0.7} metal={p[9] ?? 0} radius={0.01} />
          ) : (
            <Cylinder key={i} radius={p[1]} height={p[2]} position={[p[3], p[4], p[5]]} color={p[6]} radiusBottom={p[7]} rough={p[8] ?? 0.7} metal={p[9] ?? 0} />
          ),
        )}
      </>
    ),
  ]),
);
