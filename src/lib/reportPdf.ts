/**
 * PDF da apresentação: capa, um slide por ambiente e o relatório.
 *
 * Gerado inteiramente no navegador — não existe servidor para isso, e não faz
 * falta: o marceneiro clica, baixa e manda no WhatsApp.
 *
 * A audiência do PDF é a do `ReportModel` recebido, então exportar a versão do
 * cliente é impossível de confundir com a interna: são dois modelos diferentes,
 * construídos separadamente em `report.ts`.
 */
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ReportModel } from './report';
import { formatCurrency, formatDate } from './format';

export interface PdfSlide {
  title: string;
  note: string;
  imageDataUrl: string;
  widthPx: number;
  heightPx: number;
}

export interface ReportPdfParams {
  report: ReportModel;
  slides?: PdfSlide[];
  /** Imagem de capa (normalmente o móvel em 3D ou o primeiro ambiente). */
  coverImageDataUrl?: string | null;
  coverAspect?: number;
}

const PAGE_WIDTH_MM = 210;
const PAGE_HEIGHT_MM = 297;
const MARGIN_MM = 14;
const CONTENT_WIDTH_MM = PAGE_WIDTH_MM - MARGIN_MM * 2;

const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_500: [number, number, number] = [100, 116, 139];
const SLATE_200: [number, number, number] = [226, 232, 240];

type DocWithTable = jsPDF & { lastAutoTable?: { finalY: number } };

function tableEndY(doc: jsPDF, fallback: number): number {
  const finalY = (doc as DocWithTable).lastAutoTable?.finalY;
  return typeof finalY === 'number' ? finalY : fallback;
}

/** Encaixa uma imagem numa caixa preservando a proporção. */
function fitImage(
  widthPx: number,
  heightPx: number,
  maxWidthMm: number,
  maxHeightMm: number,
): { width: number; height: number } {
  const safeWidth = widthPx > 0 ? widthPx : 1;
  const safeHeight = heightPx > 0 ? heightPx : 1;
  const scale = Math.min(maxWidthMm / safeWidth, maxHeightMm / safeHeight);
  return { width: safeWidth * scale, height: safeHeight * scale };
}

function drawFooter(doc: jsPDF, report: ReportModel, pageLabel: string) {
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_500);
  doc.text(report.projectName, MARGIN_MM, PAGE_HEIGHT_MM - 8);
  doc.text(pageLabel, PAGE_WIDTH_MM - MARGIN_MM, PAGE_HEIGHT_MM - 8, { align: 'right' });
  if (report.watermark) {
    doc.text('Orçamento gerado com Móveis Planejados', PAGE_WIDTH_MM / 2, PAGE_HEIGHT_MM - 8, { align: 'center' });
  }
}

/** Condições comerciais + aceite. Devolve a nova posição vertical. */
function drawTerms(doc: jsPDF, terms: NonNullable<ReportModel['terms']>, startY: number): number {
  let y = startY;
  const room = (needed: number) => {
    if (y + needed > PAGE_HEIGHT_MM - 20) {
      doc.addPage();
      y = MARGIN_MM + 8;
    }
  };

  room(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...SLATE_900);
  doc.text('Condições', MARGIN_MM, y);
  y += 6;

  doc.setFontSize(9);
  for (const line of terms.lines) {
    room(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_500);
    doc.text(line.label, MARGIN_MM, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...SLATE_900);
    const wrapped = doc.splitTextToSize(line.value, CONTENT_WIDTH_MM - 52) as string[];
    doc.text(wrapped, MARGIN_MM + 52, y);
    y += Math.max(wrapped.length, 1) * 4.6 + 1;
  }

  for (const [title, items] of [
    ['Incluso no valor', terms.inclusions],
    ['Não incluso', terms.exclusions],
  ] as const) {
    if (items.length === 0) continue;
    room(14);
    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_900);
    doc.text(title, MARGIN_MM, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    for (const item of items) {
      room(6);
      const wrapped = doc.splitTextToSize(`• ${item}`, CONTENT_WIDTH_MM) as string[];
      doc.text(wrapped, MARGIN_MM, y);
      y += wrapped.length * 4.4;
    }
  }

  if (terms.acceptance) {
    room(34);
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_900);
    doc.text('Aceite do cliente', MARGIN_MM, y);
    y += 14;
    doc.setDrawColor(...SLATE_500);
    doc.line(MARGIN_MM, y, MARGIN_MM + 100, y);
    doc.line(MARGIN_MM + 112, y, MARGIN_MM + 160, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_500);
    doc.text('Assinatura', MARGIN_MM, y + 4);
    doc.text('Data', MARGIN_MM + 112, y + 4);
    y += 10;
  }

  return y + 4;
}

function drawCover(doc: jsPDF, params: ReportPdfParams) {
  const { report } = params;

  doc.setFillColor(...SLATE_900);
  doc.rect(0, 0, PAGE_WIDTH_MM, 52, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text(report.projectName, MARGIN_MM, 26, { maxWidth: CONTENT_WIDTH_MM });

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(`${report.furnitureTypeName} · ${report.moduleLabel}`, MARGIN_MM, 36);

  doc.setFontSize(9);
  const business = report.business;
  const headline =
    report.audience === 'cliente'
      ? business?.name
        ? `Proposta · ${business.name}`
        : 'Proposta de móvel planejado'
      : 'Relatório interno de produção';
  doc.text(headline, MARGIN_MM, 44);
  if (report.audience === 'cliente' && business && (business.phone || business.city)) {
    doc.text([business.phone, business.city].filter(Boolean).join(' · '), PAGE_WIDTH_MM - MARGIN_MM, 44, {
      align: 'right',
    });
  }

  let cursorY = 64;

  doc.setTextColor(...SLATE_900);
  doc.setFontSize(10);
  if (report.clientName) {
    doc.text(`Cliente: ${report.clientName}`, MARGIN_MM, cursorY);
    cursorY += 6;
  }
  doc.setTextColor(...SLATE_500);
  doc.text(`Emitido em ${formatDate(report.generatedAt)}`, MARGIN_MM, cursorY);
  cursorY += 6;
  if (report.validUntil) {
    doc.text(`Válido até ${formatDate(report.validUntil)}`, MARGIN_MM, cursorY);
    cursorY += 6;
  }

  if (report.intro && report.audience === 'cliente') {
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(report.intro, CONTENT_WIDTH_MM) as string[];
    const visible = lines.slice(0, 7);
    doc.text(visible, MARGIN_MM, cursorY + 2);
    cursorY += visible.length * 4.2 + 4;
  }

  const cover = params.coverImageDataUrl;
  if (cover) {
    const aspect = params.coverAspect && params.coverAspect > 0 ? params.coverAspect : 0.66;
    const { width, height } = fitImage(
      1000,
      1000 * aspect,
      CONTENT_WIDTH_MM,
      PAGE_HEIGHT_MM - cursorY - 42,
    );
    doc.addImage(cover, 'JPEG', MARGIN_MM + (CONTENT_WIDTH_MM - width) / 2, cursorY + 4, width, height);
    cursorY += height + 12;
  }

  doc.setDrawColor(...SLATE_200);
  doc.line(MARGIN_MM, PAGE_HEIGHT_MM - 30, PAGE_WIDTH_MM - MARGIN_MM, PAGE_HEIGHT_MM - 30);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...SLATE_900);
  doc.text(report.finalCostLabel, MARGIN_MM, PAGE_HEIGHT_MM - 20);
  doc.text(formatCurrency(report.finalCost), PAGE_WIDTH_MM - MARGIN_MM, PAGE_HEIGHT_MM - 20, {
    align: 'right',
  });

  drawFooter(doc, report, 'Capa');
}

function drawSlide(doc: jsPDF, report: ReportModel, slide: PdfSlide, index: number, total: number) {
  doc.addPage();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...SLATE_900);
  doc.text(slide.title, MARGIN_MM, MARGIN_MM + 6, { maxWidth: CONTENT_WIDTH_MM });

  const { width, height } = fitImage(
    slide.widthPx,
    slide.heightPx,
    CONTENT_WIDTH_MM,
    PAGE_HEIGHT_MM - MARGIN_MM * 2 - 40,
  );
  doc.addImage(
    slide.imageDataUrl,
    'JPEG',
    MARGIN_MM + (CONTENT_WIDTH_MM - width) / 2,
    MARGIN_MM + 12,
    width,
    height,
  );

  if (slide.note.trim() !== '') {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...SLATE_500);
    doc.text(slide.note, MARGIN_MM, MARGIN_MM + 20 + height, { maxWidth: CONTENT_WIDTH_MM });
  }

  drawFooter(doc, report, `Ambiente ${index + 1} de ${total}`);
}

function drawReport(doc: jsPDF, report: ReportModel) {
  doc.addPage();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...SLATE_900);
  doc.text(
    report.audience === 'cliente' ? 'Detalhamento do orçamento' : 'Relatório de produção',
    MARGIN_MM,
    MARGIN_MM + 6,
  );

  autoTable(doc, {
    startY: MARGIN_MM + 12,
    margin: { left: MARGIN_MM, right: MARGIN_MM },
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.5 },
    columnStyles: { 0: { textColor: SLATE_500, cellWidth: 55 }, 1: { fontStyle: 'bold' } },
    body: report.highlights.map((highlight) => [highlight.label, highlight.value]),
  });

  let cursorY = tableEndY(doc, MARGIN_MM + 40) + 8;

  for (const section of report.sections) {
    const head = section.showMoney
      ? [['Item', 'Detalhe', 'Qtd.', 'Unitário', 'Total']]
      : [['Item', 'Detalhe', 'Quantidade e medidas']];

    const body = section.rows.map((row) =>
      section.showMoney
        ? [
            row.label,
            row.detail,
            row.quantity,
            row.unitValue === null ? '—' : formatCurrency(row.unitValue),
            row.totalValue === null ? '—' : formatCurrency(row.totalValue),
          ]
        : [row.label, row.detail, row.quantity],
    );

    if (body.length === 0) {
      body.push(section.showMoney ? ['—', '', '', '', ''] : ['—', '', '']);
    }

    autoTable(doc, {
      startY: cursorY,
      margin: { left: MARGIN_MM, right: MARGIN_MM },
      head,
      body,
      headStyles: { fillColor: SLATE_900, textColor: 255, fontSize: 9 },
      styles: { fontSize: 9, cellPadding: 2 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: section.showMoney
        ? { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } }
        : { 2: { halign: 'right' } },
    });

    cursorY = tableEndY(doc, cursorY) + 4;

    if (section.showMoney && section.total !== null) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...SLATE_900);
      doc.text(
        `Subtotal: ${formatCurrency(section.total)}`,
        PAGE_WIDTH_MM - MARGIN_MM,
        cursorY,
        { align: 'right' },
      );
      cursorY += 8;
    }

    if (cursorY > PAGE_HEIGHT_MM - 50) {
      doc.addPage();
      cursorY = MARGIN_MM + 8;
    }
  }

  if (report.internalTotals) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: MARGIN_MM, right: MARGIN_MM },
      theme: 'plain',
      styles: { fontSize: 10, cellPadding: 1.5 },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
      body: [
        ['Chapas', formatCurrency(report.internalTotals.materials)],
        ['Ferragens', formatCurrency(report.internalTotals.hardware)],
        ['Custo de fabricação', formatCurrency(report.internalTotals.subtotal)],
        ...(report.internalTotals.extras > 0
          ? [['Serviços cobrados', formatCurrency(report.internalTotals.extras)]]
          : []),
        [
          `Lucro sobre o custo (${report.internalTotals.marginPercent}%)`,
          formatCurrency(report.internalTotals.marginValue),
        ],
      ],
    });
    cursorY = tableEndY(doc, cursorY) + 6;
  }

  doc.setDrawColor(...SLATE_200);
  doc.line(MARGIN_MM, cursorY, PAGE_WIDTH_MM - MARGIN_MM, cursorY);
  cursorY += 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...SLATE_900);
  doc.text(report.finalCostLabel, MARGIN_MM, cursorY);
  doc.text(formatCurrency(report.finalCost), PAGE_WIDTH_MM - MARGIN_MM, cursorY, {
    align: 'right',
  });
  cursorY += 10;

  if (report.terms) cursorY = drawTerms(doc, report.terms, cursorY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_500);
  if (cursorY > PAGE_HEIGHT_MM - 40) {
    doc.addPage();
    cursorY = MARGIN_MM + 8;
  }
  for (const note of report.notes) {
    doc.text(`· ${note}`, MARGIN_MM, cursorY, { maxWidth: CONTENT_WIDTH_MM });
    cursorY += 5;
  }

  drawFooter(doc, report, 'Orçamento');
}

export function buildReportPdf(params: ReportPdfParams): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

  drawCover(doc, params);

  const slides = params.slides ?? [];
  slides.forEach((slide, index) => drawSlide(doc, params.report, slide, index, slides.length));

  drawReport(doc, params.report);

  return doc;
}

/** Nome de arquivo seguro, sem acentos nem barras. */
export function pdfFileName(report: ReportModel): string {
  const slug = report.projectName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  const suffix = report.audience === 'cliente' ? 'proposta' : 'producao';
  return `${slug || 'projeto'}-${suffix}.pdf`;
}

export function downloadReportPdf(params: ReportPdfParams): void {
  buildReportPdf(params).save(pdfFileName(params.report));
}
