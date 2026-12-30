import { strToU8, zipSync } from 'fflate';
import type { Currency } from '../calc/types';
import { CATEGORY_NAME, type Report } from './report';

/**
 * Excel de verdad (.xlsx) con formato: hoja "Resumen" (saldos, quién le paga a quién y
 * categorías) y hoja "Gastos" (con filtros y encabezado fijo). Un .xlsx es un zip con XML
 * adentro; se arma a mano para no sumar una librería pesada.
 * Los textos van siempre como texto: un gasto llamado "=ALGO()" no se ejecuta como fórmula.
 */

const STYLES = [
  'normal', 'titulo', 'sub', 'seccion', 'encabezado', 'encabezadoDer', 'texto', 'fecha',
  'ars', 'usd', 'saldoArs', 'saldoUsd', 'totalTexto', 'totalArs', 'totalUsd',
] as const;
type Style = (typeof STYLES)[number];
type Cell = { v: string | number; s: Style } | null;
interface SheetDef { name: string; rows: Cell[][]; widths: number[]; freezeRow?: number; filterTo?: string }

const t = (v: string, s: Style = 'texto'): Cell => ({ v, s });
const MONEY: Record<Currency, { normal: Style; saldo: Style; total: Style }> = {
  ARS: { normal: 'ars', saldo: 'saldoArs', total: 'totalArs' },
  USD: { normal: 'usd', saldo: 'saldoUsd', total: 'totalUsd' },
};
const money = (cents: number, c: Currency, kind: 'normal' | 'saldo' | 'total' = 'normal'): Cell => ({ v: cents / 100, s: MONEY[c][kind] });

/** "2027-01-10" → número de día de Excel (así se puede ordenar y filtrar por fecha). */
export function excelDate(iso: string): number {
  return Math.round(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000) + 25_569;
}

/** 0 → "A", 25 → "Z", 26 → "AA". */
export function columnName(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Escapa el texto y saca los caracteres de control, que harían que Excel no abra el archivo. */
export function xmlText(v: string): string {
  return v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function summarySheet(r: Report): SheetDef {
  const rows: Cell[][] = [[t(r.title, 'titulo')]];
  const sub = [r.dates, r.status === 'finalizado' ? 'Grupo finalizado' : null].filter(Boolean).join(' · ');
  if (sub) rows.push([t(sub, 'sub')]);
  for (const c of r.currencies) {
    const label = c.currency === 'ARS' ? 'pesos' : 'dólares';
    rows.push([], [t(`Saldos en ${label}`, 'seccion')]);
    rows.push([t('Persona', 'encabezado'), t('Puso', 'encabezadoDer'), t('Le tocaba', 'encabezadoDer'), t('Saldo', 'encabezadoDer'), t('', 'encabezado')]);
    for (const p of c.people) {
      rows.push([t(p.name), money(p.paid, c.currency), money(p.owed, c.currency), money(p.balance, c.currency, 'saldo'),
        t(p.balance > 0 ? 'Le deben' : p.balance < 0 ? 'Debe' : 'Al día')]);
    }
    rows.push([], [t(`Quién le paga a quién (${label})`, 'seccion')]);
    if (c.transfers.length === 0) {
      rows.push([t('Están todos al día.', 'normal')]);
    } else {
      rows.push([t('Paga', 'encabezado'), t('Cobra', 'encabezado'), t('Monto', 'encabezadoDer'), t('Alias o CBU', 'encabezado'), t('Estado', 'encabezado')]);
      for (const x of c.transfers) {
        rows.push([t(x.fromName), t(x.toName), money(x.amount_cents, c.currency), t(x.toAlias ?? ''),
          t(x.status === 'pagada' ? 'Pagada' : x.status === 'pendiente' ? 'Pendiente' : '')]);
      }
    }
    if (c.categories.length > 0) {
      rows.push([], [t(`Por categoría (${label})`, 'seccion')]);
      rows.push([t('Categoría', 'encabezado'), t('Total', 'encabezadoDer')]);
      for (const k of c.categories) rows.push([t(k.name), money(k.cents, c.currency)]);
      rows.push([t('Total', 'totalTexto'), money(c.totalCents, c.currency, 'total')]);
    }
  }
  return { name: 'Resumen', rows, widths: [26, 20, 18, 28, 13] };
}

function expensesSheet(r: Report): SheetDef {
  const head = [t('Fecha', 'encabezado'), t('Descripción', 'encabezado'), t('Categoría', 'encabezado'), t('Pagó', 'encabezado'),
    t('Moneda', 'encabezado'), t('Monto', 'encabezadoDer'), ...r.people.map((p) => t(`Le toca a ${p.name}`, 'encabezadoDer'))];
  const rows: Cell[][] = [head];
  for (const x of r.expenses) {
    rows.push([
      { v: excelDate(x.spent_on), s: 'fecha' }, t(x.description), t(CATEGORY_NAME[x.category ?? 'sin_categoria'] ?? ''), t(x.payerText),
      t(x.currency === 'ARS' ? 'Pesos' : 'Dólares'), money(x.amount_cents, x.currency),
      ...r.people.map((p) => {
        const s = x.splits.find((sp) => sp.participant_id === p.id);
        return s ? money(s.owed_cents, x.currency) : null;
      }),
    ]);
  }
  return {
    name: 'Gastos', rows, freezeRow: 1, filterTo: columnName(head.length - 1),
    widths: [12, 32, 16, 28, 10, 18, ...r.people.map((p) => Math.min(30, Math.max(18, p.name.length + 11)))],
  };
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

function stylesXml(): string {
  // Fuentes: 0 normal, 1 título, 2 gris, 3 sección, 4 blanca negrita, 5 negrita.
  const font = (size: number, color: string, bold = false) =>
    `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="FF${color}"/><name val="Calibri"/><family val="2"/></font>`;
  const xf = (num: number, f: number, fill: number, border: number, align = '') =>
    `<xf numFmtId="${num}" fontId="${f}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"`
    + (align ? ` applyAlignment="1"><alignment ${align}/></xf>` : '/>');
  const top = 'vertical="top" wrapText="1"';
  const right = 'horizontal="right" vertical="top"';
  const xfs: Record<Style, string> = {
    normal: xf(0, 0, 0, 0), titulo: xf(0, 1, 0, 0), sub: xf(0, 2, 0, 0), seccion: xf(0, 3, 0, 0),
    encabezado: xf(0, 4, 2, 0, 'vertical="center" wrapText="1"'),
    encabezadoDer: xf(0, 4, 2, 0, 'horizontal="right" vertical="center" wrapText="1"'),
    texto: xf(0, 0, 0, 1, top), fecha: xf(164, 0, 0, 1, 'horizontal="left" vertical="top"'),
    ars: xf(165, 0, 0, 1, right), usd: xf(166, 0, 0, 1, right),
    saldoArs: xf(167, 5, 0, 1, right), saldoUsd: xf(168, 5, 0, 1, right),
    totalTexto: xf(0, 5, 3, 1), totalArs: xf(165, 5, 3, 1, right), totalUsd: xf(166, 5, 3, 1, right),
  };
  const fmt = (id: number, code: string) => `<numFmt numFmtId="${id}" formatCode="${xmlText(code)}"/>`;
  const saldo = (sym: string) => `[Color10]+"${sym}" #,##0.00;[Red]-"${sym}" #,##0.00;"${sym}" 0`;
  const solid = (c: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`;
  return `${XML}<styleSheet xmlns="${NS}">`
    + `<numFmts count="5">${fmt(164, 'dd/mm/yyyy')}${fmt(165, '"$" #,##0.00')}${fmt(166, '"US$" #,##0.00')}${fmt(167, saldo('$'))}${fmt(168, saldo('US$'))}</numFmts>`
    + `<fonts count="6">${font(11, '1C1917')}${font(18, '284466', true)}${font(11, '78716C')}${font(13, '284466', true)}${font(11, 'FFFFFF', true)}${font(11, '1C1917', true)}</fonts>`
    + `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${solid('0369A1')}${solid('F5EEE2')}</fills>`
    + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'
    + '<border><left/><right/><top/><bottom style="thin"><color rgb="FFE7E5E4"/></bottom><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${STYLES.length}">${STYLES.map((s) => xfs[s]).join('')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}

export function buildXlsx(r: Report): Uint8Array<ArrayBuffer> {
  const sheets = [summarySheet(r), expensesSheet(r)];
  const strings = new Map<string, number>();
  let used = 0;

  const cellXml = (c: Cell, ref: string) => {
    if (!c) return '';
    const s = STYLES.indexOf(c.s);
    if (typeof c.v === 'number') return `<c r="${ref}" s="${s}"><v>${c.v}</v></c>`;
    if (c.v === '') return `<c r="${ref}" s="${s}"/>`;
    if (!strings.has(c.v)) strings.set(c.v, strings.size);
    used++;
    return `<c r="${ref}" s="${s}" t="s"><v>${strings.get(c.v)}</v></c>`;
  };

  const sheetXml = (d: SheetDef, i: number) => {
    const pane = d.freezeRow
      ? `<pane ySplit="${d.freezeRow}" topLeftCell="A${d.freezeRow + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>` : '';
    const cols = d.widths.map((w, n) => `<col min="${n + 1}" max="${n + 1}" width="${w}" customWidth="1"/>`).join('');
    const rows = d.rows.map((row, y) =>
      `<row r="${y + 1}">${row.map((c, x) => cellXml(c, `${columnName(x)}${y + 1}`)).join('')}</row>`).join('');
    return `${XML}<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`
      + `<sheetViews><sheetView showGridLines="0"${i === 0 ? ' tabSelected="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews>`
      + `<cols>${cols}</cols><sheetData>${rows}</sheetData>`
      + (d.filterTo ? `<autoFilter ref="A1:${d.filterTo}${d.rows.length}"/>` : '')
      + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
      + '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  };

  const bodies = sheets.map(sheetXml); // primero las hojas: llenan la tabla de textos
  const names = sheets.map((d, i) => (d.filterTo
    ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${d.name}!$A$1:$${d.filterTo}$${d.rows.length}</definedName>` : '')).join('');
  const n = sheets.length;
  const files: Record<string, string> = {
    '[Content_Types].xml': `${XML}<Types xmlns="${PKG}/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + `<Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/>`
      + `<Override PartName="/xl/sharedStrings.xml" ContentType="${CT}.sharedStrings+xml"/>`
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join('') + '</Types>',
    '_rels/.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>`
      + sheets.map((d, i) => `<sheet name="${d.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')
      + `</sheets><definedNames>${names}</definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PKG}/relationships">`
      + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${n + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${n + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    'xl/styles.xml': stylesXml(),
    'xl/sharedStrings.xml': `${XML}<sst xmlns="${NS}" count="${used}" uniqueCount="${strings.size}">`
      + [...strings.keys()].map((v) => `<si><t xml:space="preserve">${xmlText(v)}</t></si>`).join('') + '</sst>',
  };
  bodies.forEach((b, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = b; });
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))) as Uint8Array<ArrayBuffer>;
}
