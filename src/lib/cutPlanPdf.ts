/**
 * PDFs da oficina: plano de corte (uma página por chapa) e etiquetas das
 * peças. Gerados no navegador, como o PDF da proposta.
 */
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { edgingMmFor } from './cutPlan';
import type { CutPlan, CutSheet } from './cutPlan';
import { ROLE_LABELS } from './furnitureTypes';
import type { Material } from '../types';

type DocWithTable = jsPDF & { lastAutoTable?: { finalY: number } };

const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_500: [number, number, number] = [100, 116, 139];

function slug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'projeto'
  );
}

function drawSheet(doc: jsPDF, sheet: CutSheet, total: number, material: Material | undefined, projectName: string) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...SLATE_900);
  doc.text(`Chapa ${sheet.number} de ${total} — ${material?.name ?? 'material'}`, margin, margin + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE_500);
  doc.text(
    `${sheet.widthMm} × ${sheet.heightMm} mm · aproveitamento ${Math.round(sheet.utilization * 100)}% · ${sheet.placements.length} peças`,
    margin,
    margin + 10,
  );

  const boxW = pageW - margin * 2;
  const boxH = pageH - margin * 2 - 22;
  const scale = Math.min(boxW / sheet.widthMm, boxH / sheet.heightMm);
  const originX = margin;
  const originY = margin + 16;

  doc.setDrawColor(...SLATE_900);
  doc.setLineWidth(0.4);
  doc.setFillColor(248, 250, 252);
  doc.rect(originX, originY, sheet.widthMm * scale, sheet.heightMm * scale, 'FD');

  doc.setLineWidth(0.2);
  for (const placement of sheet.placements) {
    const x = originX + placement.x * scale;
    const y = originY + placement.y * scale;
    const w = placement.widthMm * scale;
    const h = placement.heightMm * scale;
    doc.setFillColor(placement.rotated ? 254 : 226, placement.rotated ? 243 : 232, placement.rotated ? 199 : 240);
    doc.rect(x, y, w, h, 'FD');

    doc.setTextColor(...SLATE_900);
    doc.setFont('helvetica', 'bold');
    const big = w > 22 && h > 9;
    if (big) {
      doc.setFontSize(8);
      doc.text(placement.piece.label, x + 1.5, y + 4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.text(`${placement.widthMm} × ${placement.heightMm}`, x + 1.5, y + 7.5);
      if (h > 14 && w > 30) doc.text(placement.piece.name.slice(0, Math.floor(w / 1.3)), x + 1.5, y + 10.8);
    } else if (w > 8 && h > 4) {
      doc.setFontSize(5.5);
      doc.text(placement.piece.label, x + 0.8, y + 3);
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_500);
  doc.text(projectName, margin, pageH - 6);
  if (sheet.placements.some((p) => p.rotated)) {
    doc.text('Peças em amarelo estão giradas 90°: confira o sentido do veio.', pageW - margin, pageH - 6, { align: 'right' });
  }
}

export function buildCutPlanPdf(plan: CutPlan, materials: Material[], projectName: string): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const materialById = new Map(materials.map((material) => [material.id, material]));

  // Resumo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...SLATE_900);
  doc.text(`Plano de corte — ${projectName}`, 12, 18);

  const perMaterial = new Map<string, { sheets: number; used: number; total: number }>();
  for (const sheet of plan.sheets) {
    const entry = perMaterial.get(sheet.materialId) ?? { sheets: 0, used: 0, total: 0 };
    entry.sheets += 1;
    entry.total += sheet.widthMm * sheet.heightMm;
    entry.used += sheet.utilization * sheet.widthMm * sheet.heightMm;
    perMaterial.set(sheet.materialId, entry);
  }

  autoTable(doc, {
    startY: 26,
    margin: { left: 12, right: 12 },
    head: [['Material', 'Chapas', 'Aproveitamento']],
    body: [...perMaterial].map(([id, entry]) => [
      materialById.get(id)?.name ?? '—',
      String(entry.sheets),
      `${Math.round((entry.used / entry.total) * 100)}%`,
    ]),
    headStyles: { fillColor: SLATE_900 },
    styles: { fontSize: 10 },
  });
  const endY = (doc as DocWithTable).lastAutoTable?.finalY ?? 60;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_900);
  doc.text(`${plan.pieceCount} peças · fita de borda: ${plan.edgingMeters.toFixed(2).replace('.', ',')} m (some ~10% de sobra)`, 12, endY + 10);
  if (plan.unplaced.length > 0) {
    doc.setTextColor(180, 30, 30);
    doc.text(
      `Atenção: ${plan.unplaced.length} peça(s) não cabem na chapa: ${plan.unplaced.map((p) => p.label).join(', ')}`,
      12,
      endY + 17,
    );
  }

  plan.sheets.forEach((sheet) => {
    doc.addPage('a4', 'landscape');
    drawSheet(doc, sheet, plan.sheets.length, materialById.get(sheet.materialId), projectName);
  });

  return doc;
}

export function downloadCutPlanPdf(plan: CutPlan, materials: Material[], projectName: string): void {
  buildCutPlanPdf(plan, materials, projectName).save(`${slug(projectName)}-plano-de-corte.pdf`);
}

/** Etiquetas em grade 2 × 7 por página A4, para colar em cada peça cortada. */
export function buildLabelsPdf(plan: CutPlan, materials: Material[], projectName: string): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const materialById = new Map(materials.map((material) => [material.id, material]));

  const cols = 2;
  const rows = 7;
  const labelW = 90;
  const labelH = 38;
  const left = (210 - cols * labelW) / 2;
  const top = (297 - rows * labelH) / 2;

  const entries = plan.sheets.flatMap((sheet) => sheet.placements.map((placement) => ({ sheet, placement })));
  entries.sort((a, b) => a.placement.piece.label.localeCompare(b.placement.piece.label));

  entries.forEach(({ sheet, placement }, index) => {
    const slot = index % (cols * rows);
    if (index > 0 && slot === 0) doc.addPage();
    const x = left + (slot % cols) * labelW;
    const y = top + Math.floor(slot / cols) * labelH;
    const piece = placement.piece;

    doc.setDrawColor(150, 160, 175);
    doc.setLineWidth(0.2);
    doc.rect(x, y, labelW, labelH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(...SLATE_900);
    doc.text(piece.label, x + 4, y + 13);

    doc.setFontSize(10);
    doc.text(piece.name.slice(0, 26), x + 28, y + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_500);
    doc.text(`${ROLE_LABELS[piece.role]} · ${materialById.get(piece.materialId)?.name ?? ''}`.slice(0, 40), x + 28, y + 13);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...SLATE_900);
    doc.text(`${piece.widthMm} × ${piece.heightMm} mm`, x + 4, y + 24);

    const edging = edgingMmFor(piece.role, piece.widthMm, piece.heightMm);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_500);
    doc.text(
      `Chapa ${sheet.number}${placement.rotated ? ' (girada)' : ''}${edging > 0 ? ` · fita ${(edging / 1000).toFixed(2).replace('.', ',')} m` : ''}`,
      x + 4,
      y + 30,
    );
    doc.text(projectName.slice(0, 40), x + 4, y + 35);
  });

  return doc;
}

export function downloadLabelsPdf(plan: CutPlan, materials: Material[], projectName: string): void {
  buildLabelsPdf(plan, materials, projectName).save(`${slug(projectName)}-etiquetas.pdf`);
}
