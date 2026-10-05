/**
 * Plano de corte em DXF (R12, texto puro): a chapa e cada peça como retângulos,
 * uma chapa ao lado da outra, em milímetros. Abre em qualquer CAD e na maioria
 * dos softwares de CNC e de corte, que costumam aceitar DXF de contornos.
 *
 * Camadas: CHAPA (contorno da chapa), PECAS (contorno de cada peça) e TEXTO
 * (etiqueta e medidas). O eixo Y do DXF sobe, o do plano desce: o Y é invertido
 * para a chapa abrir igual à da tela.
 */
import type { CutPlan } from './cutPlan';

const SHEET_GAP_MM = 300;

function pair(code: number, value: string | number): string {
  return `${code}\n${value}\n`;
}

function line(layer: string, x1: number, y1: number, x2: number, y2: number): string {
  return pair(0, 'LINE') + pair(8, layer) + pair(10, x1) + pair(20, y1) + pair(30, 0) + pair(11, x2) + pair(21, y2) + pair(31, 0);
}

function rect(layer: string, x: number, y: number, w: number, h: number): string {
  return line(layer, x, y, x + w, y) + line(layer, x + w, y, x + w, y + h) + line(layer, x + w, y + h, x, y + h) + line(layer, x, y + h, x, y);
}

function text(x: number, y: number, height: number, value: string): string {
  const safe = value.replace(/[^\x20-\x7E]/g, '?');
  return pair(0, 'TEXT') + pair(8, 'TEXTO') + pair(10, x) + pair(20, y) + pair(30, 0) + pair(40, height) + pair(1, safe);
}

export function buildCutPlanDxf(plan: CutPlan): string {
  let body = pair(0, 'SECTION') + pair(2, 'ENTITIES');
  let offsetX = 0;

  for (const sheet of plan.sheets) {
    body += rect('CHAPA', offsetX, 0, sheet.widthMm, sheet.heightMm);
    body += text(offsetX, sheet.heightMm + 40, 40, `Chapa ${sheet.number}`);
    for (const placement of sheet.placements) {
      const x = offsetX + placement.x;
      const y = sheet.heightMm - placement.y - placement.heightMm;
      body += rect('PECAS', x, y, placement.widthMm, placement.heightMm);
      const size = Math.max(Math.min(placement.widthMm, placement.heightMm) / 8, 12);
      body += text(x + 10, y + placement.heightMm - size - 10, size, `${placement.piece.label} ${placement.widthMm}x${placement.heightMm}`);
    }
    offsetX += sheet.widthMm + SHEET_GAP_MM;
  }

  return body + pair(0, 'ENDSEC') + pair(0, 'EOF');
}
