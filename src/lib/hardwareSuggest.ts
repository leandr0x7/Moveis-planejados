/**
 * Ferragens sugeridas a partir do projeto: dobradiças por altura de porta,
 * corrediças por gaveta, puxadores pelo estilo escolhido, pinos de prateleira
 * e fita de borda. O marceneiro confere e aplica — é um ponto de partida que
 * evita esquecer ferragem no orçamento, não uma regra fixa.
 *
 * As ferragens são achadas pelo NOME no catálogo (dobradiça, corrediça…),
 * porque cada marceneiro cadastra as suas; se ele não tem o item, não há
 * sugestão para ele.
 */
import { computeCutPlan } from './cutPlan';
import { getFurnitureType } from './furnitureTypes';
import { buildGrid } from './gridCabinet';
import type { StoredModule } from './modules';
import type { FurniturePiece, Hardware, HardwareSelection } from '../types';

export interface HardwareSuggestion extends HardwareSelection {
  name: string;
  reason: string;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/** Primeiro item do catálogo cujo nome tem todas as palavras e nenhuma das proibidas. */
function find(catalog: Hardware[], include: string[], exclude: string[] = []): Hardware | undefined {
  return catalog.find((item) => {
    const name = normalize(item.name);
    return include.every((word) => name.includes(word)) && !exclude.some((word) => name.includes(word));
  });
}

/** Quantas dobradiças uma porta precisa pela altura (regra comum de oficina). */
export function hingesPerDoor(heightMm: number): number {
  if (heightMm <= 900) return 2;
  if (heightMm <= 1600) return 3;
  if (heightMm <= 2100) return 4;
  return 5;
}

function count(pieces: FurniturePiece[], role: FurniturePiece['role']): number {
  return pieces.filter((piece) => piece.role === role).reduce((sum, piece) => sum + Math.max(piece.quantity, 0), 0);
}

export function suggestHardware(
  modules: StoredModule[],
  catalog: Hardware[],
  materials: Parameters<typeof computeCutPlan>[1],
): HardwareSuggestion[] {
  const out: HardwareSuggestion[] = [];
  const push = (item: Hardware | undefined, quantity: number, reason: string) => {
    if (!item || quantity <= 0) return;
    out.push({ hardware_id: item.id, quantity: Math.round(quantity * 100) / 100, name: item.name, reason });
  };

  let hinges = 0;
  let sliding = 0;
  let drawers = 0;
  let shelves = 0;
  let handleMeters = 0;
  let handleCount = 0;
  let handleStyle: StoredModule['style']['handle'] = 'barra';
  let rodMeters = 0;

  for (const entry of modules) {
    const swings = getFurnitureType(entry.furnitureType).layout.doorMode !== 'correr';
    for (const piece of entry.pieces) {
      const quantity = Math.max(piece.quantity, 0);
      if (piece.role === 'porta') {
        if (swings) hinges += hingesPerDoor(piece.height_mm) * quantity;
        else sliding += quantity;
        handleCount += quantity;
        handleMeters += (piece.height_mm / 1000) * quantity;
      } else if (piece.role === 'gaveta_frente') {
        drawers += quantity;
        handleCount += quantity;
        handleMeters += (piece.width_mm / 1000) * quantity;
      }
    }
    shelves += count(entry.pieces, 'prateleira');
    if (entry.grid) {
      // Closet em grade: o varão de cada cabide sai da própria grade.
      const lateral = entry.pieces.find((piece) => piece.role === 'lateral');
      rodMeters += buildGrid({
        spec: entry.grid,
        width_mm: entry.module.width_mm,
        height_mm: entry.module.height_mm,
        depth_mm: entry.module.depth_mm,
        thickness_mm: lateral?.depth_mm ?? 18,
      }).rodMeters;
    }
    handleStyle = entry.style.handle;
  }

  push(find(catalog, ['dobradi']), hinges, `${hinges} dobradiças: 2 a 5 por porta, conforme a altura`);
  push(find(catalog, ['corredi']), drawers, `1 par de corrediças para cada uma das ${drawers} gavetas`);

  if (handleStyle === 'perfil') {
    push(find(catalog, ['puxador', 'perfil']), handleMeters, 'Puxador perfil: a altura de cada porta e a largura de cada gaveta');
  } else if (handleStyle === 'cava') {
    push(find(catalog, ['puxador', 'cava']), handleCount, 'Uma cava por porta e gaveta');
  } else if (handleStyle === 'barra' || handleStyle === 'botao') {
    push(find(catalog, ['puxador'], ['perfil', 'cava']), handleCount, 'Um puxador por porta e gaveta');
  }

  push(find(catalog, ['suporte']), shelves * 4, '4 suportes por prateleira');
  push(find(catalog, ['varao']) ?? find(catalog, ['cabideiro']), rodMeters, `${rodMeters.toFixed(1).replace('.', ',')} m de varão para os cabides`);

  const edging = computeCutPlan(modules.flatMap((entry) => entry.pieces), materials).edgingMeters;
  push(find(catalog, ['fita']), edging * 1.1, `Fita de borda do corte (${edging.toFixed(1).replace('.', ',')} m) + 10% de sobra`);

  if (sliding > 0) {
    push(find(catalog, ['roldana']) ?? find(catalog, ['trilho']), sliding, `${sliding} portas de correr`);
  }

  return out;
}
