/**
 * PDF da apresentação: resumo com a imagem principal, os demais ambientes e o
 * orçamento detalhado.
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
import { paymentLine, reportSubtitle } from './report';
import type { ReportModel, ReportSection } from './report';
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
  /** A primeira imagem abre o documento; as outras vão para "Ambientes". */
  slides?: PdfSlide[];
}

type Color = [number, number, number];

const PAGE_WIDTH_MM = 210;
const PAGE_HEIGHT_MM = 297;
const MARGIN_MM = 14;
const RIGHT_MM = PAGE_WIDTH_MM - MARGIN_MM;
const CONTENT_WIDTH_MM = PAGE_WIDTH_MM - MARGIN_MM * 2;
const TOP_MM = 20;
/** Abaixo daqui é o rodapé. */
const BOTTOM_MM = PAGE_HEIGHT_MM - 18;

const SLATE_900: Color = [15, 23, 42];
const SLATE_500: Color = [100, 116, 139];
const SLATE_300: Color = [203, 213, 225];
const SLATE_200: Color = [226, 232, 240];
const SLATE_100: Color = [241, 245, 249];

type DocWithTable = jsPDF & { lastAutoTable?: { finalY: number } };

function tableEndY(doc: jsPDF, fallback: number): number {
  return (doc as DocWithTable).lastAutoTable?.finalY ?? fallback;
}

/** Troca a fonte e quebra o texto: a quebra depende da fonte ativa. */
function setText(doc: jsPDF, size: number, color: Color, style: 'normal' | 'bold' = 'normal') {
  doc.setFont('helvetica', style);
  doc.setFontSize(size);
  doc.setTextColor(...color);
}

function wrap(doc: jsPDF, text: string, width: number): string[] {
  return doc.splitTextToSize(text, width) as string[];
}

/** Pula de página se o bloco não couber inteiro no que resta desta. */
function ensureRoom(doc: jsPDF, y: number, needed: number): number {
  if (y + needed <= BOTTOM_MM) return y;
  doc.addPage();
  return TOP_MM;
}

/** Encaixa uma imagem na largura do texto, centralizada. Devolve a altura usada. */
function drawImage(doc: jsPDF, slide: PdfSlide, y: number, maxHeight: number): number {
  const ratio = (slide.heightPx > 0 ? slide.heightPx : 1) / (slide.widthPx > 0 ? slide.widthPx : 1);
  const width = Math.min(CONTENT_WIDTH_MM, maxHeight / ratio);
  doc.addImage(slide.imageDataUrl, 'JPEG', MARGIN_MM + (CONTENT_WIDTH_MM - width) / 2, y, width, width * ratio);
  return width * ratio;
}

/** Tabela "rótulo → valor" com linhas finas. */
function drawKeyValues(doc: jsPDF, y: number, rows: [string, string][]): number {
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_MM, right: MARGIN_MM, top: TOP_MM, bottom: PAGE_HEIGHT_MM - BOTTOM_MM },
    theme: 'plain',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: 9,
      textColor: SLATE_900,
      cellPadding: { top: 1.7, bottom: 1.7, left: 0, right: 2 },
      lineColor: SLATE_200,
      lineWidth: { bottom: 0.15 },
    },
    columnStyles: { 0: { textColor: SLATE_500, cellWidth: 66 }, 1: { fontStyle: 'bold' } },
    body: rows,
  });
  return tableEndY(doc, y);
}

function drawHeading(doc: jsPDF, text: string, y: number): number {
  setText(doc, 13, SLATE_900, 'bold');
  doc.text(text, MARGIN_MM, y);
  return y + 7;
}

/** Caixa do valor final, com a forma de pagamento embaixo. */
function drawTotal(doc: jsPDF, report: ReportModel, y: number): number {
  const payment = paymentLine(report);
  setText(doc, 8.5, SLATE_500);
  const lines = payment ? wrap(doc, payment, CONTENT_WIDTH_MM - 12) : [];
  const height = 17 + (lines.length > 0 ? lines.length * 4 + 1 : 0);
  const top = ensureRoom(doc, y, height);

  doc.setFillColor(...SLATE_100);
  doc.roundedRect(MARGIN_MM, top, CONTENT_WIDTH_MM, height, 2, 2, 'F');
  if (lines.length > 0) doc.text(lines, MARGIN_MM + 6, top + 18);
  setText(doc, 11, SLATE_900, 'bold');
  doc.text(report.finalCostLabel, MARGIN_MM + 6, top + 10.5);
  doc.setFontSize(17);
  doc.text(formatCurrency(report.finalCost), RIGHT_MM - 6, top + 11, { align: 'right' });
  return top + height;
}

// ---------------------------------------------------------------------------
// Página 1: quem, o quê e quanto
// ---------------------------------------------------------------------------

/** Devolve onde o orçamento pode continuar, ou `null` se ele deve abrir página nova. */
function drawCover(doc: jsPDF, report: ReportModel, cover: PdfSlide | undefined): number | null {
  const isClient = report.audience === 'cliente';
  const business = report.business;

  setText(doc, 20, SLATE_900, 'bold');
  const title = wrap(doc, report.projectName, CONTENT_WIDTH_MM).slice(0, 2);
  setText(doc, 10.5, SLATE_900);
  const subtitle = wrap(doc, reportSubtitle(report), CONTENT_WIDTH_MM).slice(0, 2);
  const bandHeight = 26 + title.length * 8 + subtitle.length * 5;

  doc.setFillColor(...SLATE_900);
  doc.rect(0, 0, PAGE_WIDTH_MM, bandHeight, 'F');
  setText(doc, 9, SLATE_300);
  doc.text(
    isClient ? (business?.name ? `Proposta · ${business.name}` : 'Proposta de móvel planejado') : 'Relatório interno de produção',
    MARGIN_MM,
    14,
  );
  const contact = isClient ? [business?.phone, business?.city].filter(Boolean).join(' · ') : '';
  if (contact) doc.text(contact, RIGHT_MM, 14, { align: 'right' });
  setText(doc, 20, [255, 255, 255], 'bold');
  doc.text(title, MARGIN_MM, 25);
  setText(doc, 10.5, SLATE_300);
  doc.text(subtitle, MARGIN_MM, 24 + title.length * 8);

  // Cliente e datas, lado a lado.
  let y = bandHeight + 9;
  const facts = [
    ['Cliente', report.clientName],
    ['Emitido em', formatDate(report.generatedAt)],
    ['Válido até', report.validUntil ? formatDate(report.validUntil) : null],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  const column = CONTENT_WIDTH_MM / 3;
  let factLines = 1;
  facts.forEach(([label, value], index) => {
    const x = MARGIN_MM + index * column;
    setText(doc, 8, SLATE_500);
    doc.text(label, x, y);
    setText(doc, 10, SLATE_900, 'bold');
    const lines = wrap(doc, value, column - 4).slice(0, 2);
    factLines = Math.max(factLines, lines.length);
    doc.text(lines, x, y + 5);
  });
  y += 7 + factLines * 4.5;

  setText(doc, 9.5, SLATE_900);
  const intro = isClient && report.intro ? wrap(doc, report.intro, CONTENT_WIDTH_MM) : [];

  if (cover) {
    // A imagem cede espaço para o texto e o valor ficarem nesta mesma página.
    const rest = intro.length * 4.6 + report.highlights.length * 7.5 + 62;
    y += drawImage(doc, cover, y, Math.min(Math.max(BOTTOM_MM - y - rest, 70), 118)) + 5;
    setText(doc, 8.5, SLATE_500);
    const caption = wrap(doc, [cover.title, cover.note.trim()].filter(Boolean).join(' — '), CONTENT_WIDTH_MM);
    doc.text(caption, MARGIN_MM, y);
    y += caption.length * 4 + 3;
    doc.text('Imagem ilustrativa · a cor final segue o material escolhido.', MARGIN_MM, y);
    y += 5;
  }

  if (intro.length > 0) {
    y += 1;
    for (const line of intro) {
      y = ensureRoom(doc, y, 5);
      setText(doc, 9.5, SLATE_900);
      doc.text(line, MARGIN_MM, y);
      y += 4.6;
    }
    y += 3;
  }

  y = drawHeading(doc, 'Resumo', ensureRoom(doc, y + 4, 30)) - 3;
  y = drawKeyValues(doc, y, report.highlights.map((item) => [item.label, item.value]));
  // Sem imagem o orçamento segue nesta mesma página, e o valor aparece uma vez só.
  if (!cover) return y + 14;
  drawTotal(doc, report, y + 6);
  return null;
}

// ---------------------------------------------------------------------------
// Ambientes: dois por página
// ---------------------------------------------------------------------------

function drawSlides(doc: jsPDF, slides: PdfSlide[]) {
  if (slides.length === 0) return;
  const maxHeight = 98;
  doc.addPage();
  let y = drawHeading(doc, slides.length === 1 ? 'Ambiente' : 'Ambientes', TOP_MM);

  for (const slide of slides) {
    setText(doc, 9, SLATE_500);
    const note = slide.note.trim() ? wrap(doc, slide.note.trim(), CONTENT_WIDTH_MM) : [];
    const ratio = slide.widthPx > 0 ? slide.heightPx / slide.widthPx : 1;
    y = ensureRoom(doc, y, 4 + Math.min(CONTENT_WIDTH_MM * ratio, maxHeight) + note.length * 4.2 + 5);
    setText(doc, 10, SLATE_900, 'bold');
    doc.text(slide.title, MARGIN_MM, y, { maxWidth: CONTENT_WIDTH_MM });
    y += 3;
    y += drawImage(doc, slide, y, maxHeight) + 5;
    if (note.length > 0) {
      setText(doc, 9, SLATE_500);
      doc.text(note, MARGIN_MM, y);
      y += note.length * 4.2;
    }
    y += 5;
  }
}

// ---------------------------------------------------------------------------
// Orçamento detalhado
// ---------------------------------------------------------------------------

function drawSection(doc: jsPDF, section: ReportSection, startY: number, showSubtotal: boolean): number {
  // Título nunca fica sozinho no pé da página: leva pelo menos duas linhas junto.
  let y = ensureRoom(doc, startY, 36);
  setText(doc, 11, SLATE_900, 'bold');
  doc.text(section.title, MARGIN_MM, y, { maxWidth: CONTENT_WIDTH_MM });
  if (section.hint) {
    setText(doc, 8.5, SLATE_500);
    const hint = wrap(doc, section.hint, CONTENT_WIDTH_MM);
    doc.text(hint, MARGIN_MM, y + 4.8);
    y += hint.length * 4;
  }
  y += 3.5;

  const right = { halign: 'right' as const };
  const detailLabel = section.detailLabel ?? 'Detalhe';
  const money = (value: number | null) => (value === null ? '—' : formatCurrency(value));
  const rows = section.rows.length > 0 ? section.rows : [{ label: '—', detail: '', quantity: '', unitValue: null, totalValue: null }];

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_MM, right: MARGIN_MM, top: TOP_MM, bottom: PAGE_HEIGHT_MM - BOTTOM_MM },
    theme: 'plain',
    rowPageBreak: 'avoid',
    showFoot: 'lastPage',
    styles: {
      fontSize: 8.5,
      textColor: SLATE_900,
      cellPadding: { top: 1.5, bottom: 1.5, left: 2, right: 2 },
      lineColor: SLATE_200,
      lineWidth: { bottom: 0.15 },
    },
    headStyles: { fillColor: SLATE_100, textColor: SLATE_500, fontSize: 8 },
    footStyles: { lineWidth: 0, fontStyle: 'bold' },
    // As larguras são fixas para as colunas de todas as seções ficarem alinhadas.
    columnStyles: section.showMoney
      ? {
          0: { cellWidth: 64 },
          1: { cellWidth: 44, textColor: SLATE_500 },
          2: { cellWidth: 20, ...right },
          3: { cellWidth: 27, ...right },
          4: { cellWidth: 27, fontStyle: 'bold', ...right },
        }
      : { 0: { cellWidth: 70 }, 1: { cellWidth: 62, textColor: SLATE_500 }, 2: { cellWidth: 50, ...right } },
    head: [
      section.showMoney
        ? [
            'Item',
            detailLabel,
            { content: 'Qtd.', styles: right },
            { content: 'Unitário', styles: right },
            { content: 'Total', styles: right },
          ]
        : ['Item', detailLabel, { content: 'Quantidade', styles: right }],
    ],
    body: rows.map((row) =>
      section.showMoney
        ? [row.label, row.detail, row.quantity, money(row.unitValue), money(row.totalValue)]
        : [row.label, row.detail, row.quantity],
    ),
    foot:
      showSubtotal && section.showMoney && section.total !== null
        ? [
            [
              { content: 'Subtotal', colSpan: 4, styles: { ...right, textColor: SLATE_500 } },
              { content: formatCurrency(section.total), styles: right },
            ],
          ]
        : undefined,
  });
  return tableEndY(doc, y) + 9;
}

function drawTerms(doc: jsPDF, terms: NonNullable<ReportModel['terms']>, startY: number): number {
  let y = drawHeading(doc, 'Condições', ensureRoom(doc, startY, 36)) - 3;
  y = drawKeyValues(doc, y, terms.lines.map((line) => [line.label, line.value])) + 5;

  // Incluso e não incluso lado a lado.
  const lists = (
    [
      ['Incluso no valor', terms.inclusions],
      ['Não incluso', terms.exclusions],
    ] as const
  ).filter(([, items]) => items.length > 0);
  if (lists.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_MM, right: MARGIN_MM, top: TOP_MM, bottom: PAGE_HEIGHT_MM - BOTTOM_MM },
      theme: 'plain',
      rowPageBreak: 'avoid',
      styles: { fontSize: 9, textColor: SLATE_900, cellPadding: { top: 1, bottom: 1, left: 0, right: 6 } },
      head: [lists.map(([title]) => title)],
      body: [lists.map(([, items]) => items.map((item) => `• ${item}`).join('\n'))],
    });
    y = tableEndY(doc, y) + 4;
  }
  return y;
}

function drawAcceptance(doc: jsPDF, startY: number) {
  const y = ensureRoom(doc, startY, 30);
  setText(doc, 11, SLATE_900, 'bold');
  doc.text('Aceite do cliente', MARGIN_MM, y);
  doc.setDrawColor(...SLATE_500);
  doc.setLineWidth(0.2);
  doc.line(MARGIN_MM, y + 18, MARGIN_MM + 115, y + 18);
  doc.line(MARGIN_MM + 127, y + 18, RIGHT_MM, y + 18);
  setText(doc, 8, SLATE_500);
  doc.text('Assinatura', MARGIN_MM, y + 22);
  doc.text('Data', MARGIN_MM + 127, y + 22);
}

function drawReport(doc: jsPDF, report: ReportModel, startY: number | null) {
  if (startY === null) doc.addPage();
  let y = drawHeading(
    doc,
    report.audience === 'cliente' ? 'Orçamento detalhado' : 'Relatório de produção',
    startY === null ? TOP_MM : ensureRoom(doc, startY, 46),
  );
  y += 3;

  const priced = report.sections.filter((section) => section.showMoney && section.total !== null);
  for (const section of report.sections) y = drawSection(doc, section, y, priced.length > 1);

  const totals = report.internalTotals;
  const recap: [string, string][] = totals
    ? [
        ['Chapas', formatCurrency(totals.materials)],
        ['Ferragens', formatCurrency(totals.hardware)],
        ['Custo de fabricação', formatCurrency(totals.subtotal)],
        ...(totals.extras > 0 ? [['Serviços cobrados', formatCurrency(totals.extras)] as [string, string]] : []),
        [`Lucro sobre o custo (${totals.marginPercent}%)`, formatCurrency(totals.marginValue)],
      ]
    : [];

  setText(doc, 8, SLATE_500);
  const notes = report.notes.flatMap((note) => wrap(doc, `· ${note}`, CONTENT_WIDTH_MM));
  const notesHeight = notes.length * 4 + 6;

  // O valor leva as observações junto: elas não podem sobrar sozinhas numa página.
  y = ensureRoom(doc, y, recap.length * 7.5 + 30 + (report.terms ? 0 : notesHeight));
  if (recap.length > 0) y = drawKeyValues(doc, y, recap) + 6;
  y = drawTotal(doc, report, y) + 10;

  if (report.terms) y = drawTerms(doc, report.terms, y) + 3;

  y = ensureRoom(doc, y, notesHeight);
  setText(doc, 8, SLATE_500);
  doc.text(notes, MARGIN_MM, y, { lineHeightFactor: 1.4 });
  y += notesHeight + 4;

  if (report.terms?.acceptance) drawAcceptance(doc, y);
}

/** Rodapé por último, quando já se sabe quantas páginas saíram. */
function drawFooters(doc: jsPDF, report: ReportModel) {
  const pages = doc.getNumberOfPages();
  const y = PAGE_HEIGHT_MM - 8;
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    setText(doc, 8, SLATE_500);
    doc.text(wrap(doc, report.projectName, 58)[0] ?? '', MARGIN_MM, y);
    if (report.watermark) doc.text('Orçamento gerado com Móveis Planejados', PAGE_WIDTH_MM / 2, y, { align: 'center' });
    doc.text(`Página ${page} de ${pages}`, RIGHT_MM, y, { align: 'right' });
  }
}

export function buildReportPdf({ report, slides = [] }: ReportPdfParams): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const continueAt = drawCover(doc, report, slides[0]);
  drawSlides(doc, slides.slice(1));
  drawReport(doc, report, continueAt);
  drawFooters(doc, report);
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
