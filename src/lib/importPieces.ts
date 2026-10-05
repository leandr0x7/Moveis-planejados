/**
 * Importa uma lista de peças de um CSV (planilha ou exportação de outro
 * programa de projeto). Aceita `;`, `,` ou tabulação, com ou sem cabeçalho:
 *
 *   Peça;Comprimento;Largura;Quantidade
 *   Lateral;2100;560;2
 *
 * Sem cabeçalho, a ordem é nome, comprimento, largura, quantidade. O papel
 * (lateral, porta, prateleira…) sai do nome da peça. DXF e XML de outros
 * programas não são lidos aqui: exporte a lista de peças em CSV.
 */
import { inferRoleFromName } from './furnitureTypes';
import type { PieceRole } from '../types';

export interface ImportedPiece {
  name: string;
  width_mm: number;
  height_mm: number;
  quantity: number;
  role: PieceRole;
}

export interface ImportResult {
  pieces: ImportedPiece[];
  errors: string[];
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

function splitLine(line: string, separator: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === separator && !quoted) {
      cells.push(current.trim());
      current = '';
    } else current += char;
  }
  cells.push(current.trim());
  return cells;
}

function detectSeparator(line: string): string {
  const counts = [';', '\t', ','].map((separator) => [separator, line.split(separator).length] as const);
  return counts.sort((a, b) => b[1] - a[1])[0][0];
}

function toNumber(raw: string | undefined): number {
  if (!raw) return NaN;
  const cleaned = raw.replace(/[^\d,.-]/g, '');
  if (!/\d/.test(cleaned)) return NaN;
  // "1.250,5" (milhar com ponto) e "770,5" (vírgula decimal) viram número.
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned;
  return Number(normalized);
}

const NAME_WORDS = ['peca', 'nome', 'descricao', 'item'];
const WIDTH_WORDS = ['comprimento', 'largura', 'width', 'comp', 'medida 1'];
const HEIGHT_WORDS = ['altura', 'height', 'largura', 'medida 2'];
const QTY_WORDS = ['quantidade', 'qtd', 'qtde', 'qty', 'quant'];

function columnIndex(header: string[], words: string[], used: Set<number>): number {
  const index = header.findIndex((cell, i) => !used.has(i) && words.some((word) => cell === word || cell.startsWith(`${word} `) || cell.startsWith(`${word}(`)));
  return index;
}

export function parsePiecesCsv(text: string, maxRows = 300): ImportResult {
  const lines = text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '');
  const errors: string[] = [];
  if (lines.length === 0) return { pieces: [], errors: ['O arquivo está vazio.'] };

  const separator = detectSeparator(lines[0]);
  const first = splitLine(lines[0], separator);
  // Tem cabeçalho se a primeira linha não traz nenhum número de medida.
  const hasHeader = first.every((cell) => !Number.isFinite(toNumber(cell)) || cell === '');

  let nameCol = 0;
  let widthCol = 1;
  let heightCol = 2;
  let qtyCol = 3;
  if (hasHeader) {
    const header = first.map(normalize);
    const used = new Set<number>();
    nameCol = columnIndex(header, NAME_WORDS, used);
    if (nameCol >= 0) used.add(nameCol);
    widthCol = columnIndex(header, WIDTH_WORDS, used);
    if (widthCol >= 0) used.add(widthCol);
    heightCol = columnIndex(header, HEIGHT_WORDS, used);
    if (heightCol >= 0) used.add(heightCol);
    qtyCol = columnIndex(header, QTY_WORDS, used);
    if (nameCol < 0 || widthCol < 0 || heightCol < 0) {
      return {
        pieces: [],
        errors: ['Não achei as colunas. Use o cabeçalho: Peça;Comprimento;Largura;Quantidade.'],
      };
    }
  }

  const pieces: ImportedPiece[] = [];
  lines.slice(hasHeader ? 1 : 0, (hasHeader ? 1 : 0) + maxRows).forEach((line, index) => {
    const row = splitLine(line, separator);
    const name = (row[nameCol] ?? '').slice(0, 120);
    const width = toNumber(row[widthCol]);
    const height = toNumber(row[heightCol]);
    const quantity = qtyCol >= 0 && row[qtyCol] ? toNumber(row[qtyCol]) : 1;
    const lineNumber = index + (hasHeader ? 2 : 1);

    if (!name || !(width > 0) || !(height > 0)) {
      errors.push(`Linha ${lineNumber}: faltam nome ou medidas.`);
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
      errors.push(`Linha ${lineNumber}: quantidade inválida.`);
      return;
    }
    pieces.push({
      name,
      width_mm: Math.round(width),
      height_mm: Math.round(height),
      quantity,
      role: inferRoleFromName(name),
    });
  });

  return { pieces, errors };
}
