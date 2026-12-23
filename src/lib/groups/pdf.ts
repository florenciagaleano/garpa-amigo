import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { formatDate } from '../calc/dates';
import { formatMoney } from '../calc/money';
import { CATEGORY_NAME, PERSON_HEX, type Report } from './report';

/**
 * PDF prolijo para mandar al grupo: datos del grupo, personas, quién le paga a quién,
 * resumen por persona y por categoría, y el detalle de gastos.
 * Usa las fuentes estándar del PDF (sin emojis) para que pese poco.
 */

const MARCA = '#0369A1';
const OSCURO = '#284466';
const SOL = '#E9AC38';
const GRIS = '#78716C';
const VERDE = '#15803D';
const ROJO = '#BE123C';
const M = 14; // margen en mm

/** Saca lo que las fuentes estándar del PDF no pueden dibujar (emojis, símbolos raros). */
export function pdfSafe(text: string): string {
  return text
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-')
    .replace(/[^ -~ -ÿ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function signed(cents: number, currency: Report['currencies'][number]['currency']) {
  if (cents === 0) return 'Al día';
  return `${cents > 0 ? '+' : '-'}${formatMoney(Math.abs(cents), currency)}`;
}

export function renderPdf(r: Report, opts: { logoDataUrl?: string | null; version: string; generatedOn: string }): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  let y = M;

  // ---------- Encabezado ----------
  if (opts.logoDataUrl) {
    try {
      doc.addImage(opts.logoDataUrl, 'PNG', W - M - 20, y - 4, 20, 20); // el logo es cuadrado
    } catch {
      // si el logo no carga, el PDF sale igual
    }
  }
  doc.setFont('helvetica', 'bold').setFontSize(20).setTextColor(OSCURO);
  doc.text(pdfSafe(r.title) || 'Grupo', M, y + 6, { maxWidth: W - 2 * M - 32 });
  y += 12;
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(GRIS);
  const sub = [r.dates, r.status === 'finalizado' ? 'Grupo finalizado' : `Resumen al ${formatDate(opts.generatedOn)}`].filter(Boolean).join('  ·  ');
  doc.text(sub, M, y);
  y += 4;
  doc.setDrawColor(SOL).setLineWidth(0.8).line(M, y, W - M, y);
  y += 8;

  // ---------- Personas (círculo de color con inicial) ----------
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(OSCURO).text('Participantes', M, y);
  y += 6;
  let x = M;
  doc.setFontSize(9);
  for (const p of r.people) {
    const name = pdfSafe(p.name);
    const w = 7 + doc.getTextWidth(name) + 6;
    if (x + w > W - M) { x = M; y += 8; }
    doc.setFillColor(PERSON_HEX[p.color ?? ''] ?? PERSON_HEX.pizarra!).circle(x + 2.5, y - 1.2, 2.5, 'F');
    doc.setTextColor('#FFFFFF').setFont('helvetica', 'bold').text(name.charAt(0).toUpperCase(), x + 2.5, y - 0.1, { align: 'center' });
    doc.setTextColor('#1C1917').setFont('helvetica', 'normal').text(name, x + 6.5, y);
    x += w;
  }
  y += 8;

  const tableBase = {
    margin: { left: M, right: M },
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 2, textColor: '#1C1917', lineColor: '#E7E5E4', lineWidth: 0.1 },
    headStyles: { fillColor: MARCA, textColor: '#FFFFFF', fontStyle: 'bold' as const },
    alternateRowStyles: { fillColor: '#F5F5F4' },
  };
  const after = () => ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 8;
  const heading = (text: string) => {
    if (y > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); y = M + 4; }
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(OSCURO).text(text, M, y);
    y += 3;
  };

  // ---------- Por moneda ----------
  for (const c of r.currencies) {
    const label = c.currency === 'ARS' ? 'en pesos' : 'en dólares';
    heading(`Quién le paga a quién ${label}`);
    if (c.transfers.length === 0) {
      doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(VERDE).text('Están todos al día.', M, y + 5);
      y += 12;
    } else {
      const finalized = c.transfers.some((t) => t.status);
      autoTable(doc, {
        ...tableBase, startY: y,
        head: [['Paga', 'Cobra', 'Monto', 'Alias o CBU', ...(finalized ? ['Estado'] : [])]],
        body: c.transfers.map((t) => [
          pdfSafe(t.fromName), pdfSafe(t.toName), formatMoney(t.amount_cents, c.currency), pdfSafe(t.toAlias ?? '-'),
          ...(finalized ? [t.status === 'pagada' ? 'Pagada' : 'Pendiente'] : []),
        ]),
        columnStyles: { 2: { halign: 'right', fontStyle: 'bold' } },
      });
      y = after();
    }

    heading(`Resumen por persona ${label}`);
    autoTable(doc, {
      ...tableBase, startY: y,
      head: [['Persona', 'Puso', 'Le tocaba', 'Saldo', ...(c.hasLater ? ['Hoy', 'Falta vencer'] : [])]],
      body: c.people.map((p) => [pdfSafe(p.name), formatMoney(p.paid, c.currency), formatMoney(p.owed, c.currency), signed(p.balance, c.currency),
        ...(c.hasLater ? [signed(p.balance - p.later, c.currency), p.later ? signed(p.later, c.currency) : '-'] : [])]),
      foot: [['Total gastado', formatMoney(c.totalCents, c.currency), '', '', ...(c.hasLater ? ['', ''] : [])]],
      footStyles: { fillColor: '#E7E5E4', textColor: '#1C1917', fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
      didParseCell: (d) => {
        if (d.section === 'body' && d.column.index === 3) {
          const b = c.people[d.row.index]?.balance ?? 0;
          d.cell.styles.textColor = b > 0 ? VERDE : b < 0 ? ROJO : GRIS;
        }
      },
    });
    y = after();

    if (c.categories.length > 0) {
      heading(`Por categoría ${label}`);
      autoTable(doc, {
        ...tableBase, startY: y, tableWidth: (W - 2 * M) * 0.6,
        head: [['Categoría', 'Total']],
        body: c.categories.map((k) => [k.name, formatMoney(k.cents, c.currency)]),
        columnStyles: { 1: { halign: 'right' } },
      });
      y = after();
    }
  }

  // ---------- Gastos ----------
  heading(`Gastos (${r.expenses.length})`);
  autoTable(doc, {
    ...tableBase, startY: y,
    head: [['Fecha', 'Descripción', 'Categoría', 'Pagó', 'Monto']],
    body: r.expenses.map((e) => [
      formatDate(e.spent_on), pdfSafe(e.installmentsText ? `${e.description} (${e.installmentsText})` : e.description), CATEGORY_NAME[e.category ?? 'sin_categoria'] ?? '',
      pdfSafe(e.payerText), formatMoney(e.amount_cents, e.currency),
    ]),
    columnStyles: { 0: { cellWidth: 22 }, 4: { halign: 'right', cellWidth: 30 } },
  });

  // ---------- Pie en todas las páginas ----------
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    const h = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(GRIS);
    doc.text(`Hecho con Garpa Amigo · por Flor · v${opts.version}`, M, h - 8);
    doc.text(`Página ${i} de ${pages}`, W - M, h - 8, { align: 'right' });
  }
  doc.setProperties({ title: pdfSafe(r.title), author: 'Flor', creator: `Garpa Amigo v${opts.version}` });
  return doc;
}
