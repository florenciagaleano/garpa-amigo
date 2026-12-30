import { writeFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildReport, type ReportInput } from '../report';
import { buildXlsx, columnName, excelDate, xmlText } from '../xlsx';

const input: ReportInput = {
  group: { name: 'Asado & <amigos>', start_date: '2027-01-10', end_date: null, status: 'activo' },
  people: [{ id: 'f', name: 'Flor', color: null, alias: 'flor.mp' }, { id: 'j', name: 'Juan', color: null }],
  expenses: [{
    spent_on: '2027-01-10', description: '=HIPERVINCULO("x")', category: 'comida', currency: 'ARS', amount_cents: 123456,
    payers: [{ participant_id: 'f', amount_cents: 123456 }],
    splits: [{ participant_id: 'f', owed_cents: 61728 }, { participant_id: 'j', owed_cents: 61728 }],
  }],
  balances: [
    { participant_id: 'f', currency: 'ARS', paid: '123456', owed: '61728', sent: '0', received: '0' },
    { participant_id: 'j', currency: 'ARS', paid: '0', owed: '61728', sent: '0', received: '0' },
  ],
  totals: [{ currency: 'ARS', category: 'comida', total: '123456' }],
};

const bytes = buildXlsx(buildReport(input));
if (process.env.XLSX_SALIDA) writeFileSync(process.env.XLSX_SALIDA, bytes);
const files = Object.fromEntries(Object.entries(unzipSync(bytes)).map(([k, v]) => [k, strFromU8(v)]));
const resumen = files['xl/worksheets/sheet1.xml']!;
const gastos = files['xl/worksheets/sheet2.xml']!;

describe('Excel (.xlsx)', () => {
  it('trae las dos hojas con montos y fechas como números', () => {
    expect(files['xl/workbook.xml']).toContain('name="Resumen"');
    expect(files['xl/workbook.xml']).toContain('Gastos!$A$1:$H$2');
    expect(gastos).toContain('<v>1234.56</v>');
    expect(gastos).toContain('<v>617.28</v>');
    expect(gastos).toContain(`<v>${excelDate('2027-01-10')}</v>`);
    expect(gastos).toContain('<autoFilter ref="A1:H2"/>');
    expect(resumen).toContain('<v>-617.28</v>');
  });

  it('los textos nunca son fórmulas y se escapan', () => {
    expect(Object.values(files).some((x) => x.includes('<f>'))).toBe(false);
    expect(files['xl/sharedStrings.xml']).toContain('=HIPERVINCULO(&quot;x&quot;)');
    expect(files['xl/sharedStrings.xml']).toContain('Asado &amp; &lt;amigos&gt;');
    expect(xmlText('a\u0000b\u000bc')).toBe('abc');
  });

  it('cada celda apunta a un texto y a un estilo que existen', () => {
    const textos = files['xl/sharedStrings.xml']!.match(/<si>/g)!.length;
    const estilos = Number(/<cellXfs count="(\d+)"/.exec(files['xl/styles.xml']!)![1]);
    for (const hoja of [resumen, gastos]) {
      for (const m of hoja.matchAll(/t="s"><v>(\d+)</g)) expect(Number(m[1])).toBeLessThan(textos);
      for (const m of hoja.matchAll(/ s="(\d+)"/g)) expect(Number(m[1])).toBeLessThan(estilos);
    }
  });

  it('fechas y columnas de Excel', () => {
    expect(excelDate('1900-03-01')).toBe(61);
    expect(excelDate('2027-01-01')).toBe(46388);
    expect([0, 25, 26, 51, 52, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
  });
});
