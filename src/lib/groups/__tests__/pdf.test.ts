import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderPdf, pdfSafe } from '../pdf';
import { buildReport } from '../report';

describe('PDF', () => {
  it('saca emojis y símbolos que la fuente del PDF no dibuja, pero deja tildes y ñ', () => {
    expect(pdfSafe('Cerro 🏔️ Catedral – “la mejor”')).toBe('Cerro Catedral - "la mejor"');
    expect(pdfSafe('Ñoquis con salsa')).toBe('Ñoquis con salsa');
  });

  it('genera un PDF con el grupo, las personas, las transferencias y el pie con la autora', () => {
    const report = buildReport({
      group: { name: 'Bariloche 2027 🏔️', start_date: '2027-01-10', end_date: '2027-01-17', status: 'finalizado' },
      people: [
        { id: 'f', name: 'Flor', color: 'coral', alias: 'flor.mp' },
        { id: 'b', name: 'Barbi', color: 'azul' },
        { id: 'j', name: 'Juan', color: 'oliva' },
      ],
      expenses: Array.from({ length: 45 }, (_, i) => ({
        spent_on: `2027-01-${String(10 + (i % 7)).padStart(2, '0')}`, description: `Gasto ${i + 1}`, category: 'comida',
        currency: 'ARS' as const, amount_cents: 300000,
        payers: [{ participant_id: 'f', amount_cents: 300000 }],
        splits: ['f', 'b', 'j'].map((id) => ({ participant_id: id, owed_cents: 100000 })),
      })),
      balances: [
        { participant_id: 'f', currency: 'ARS', paid: 13500000, owed: 4500000, sent: 0, received: 0 },
        { participant_id: 'b', currency: 'ARS', paid: 0, owed: 4500000, sent: 0, received: 0 },
        { participant_id: 'j', currency: 'ARS', paid: 0, owed: 4500000, sent: 0, received: 0 },
      ],
      totals: [{ currency: 'ARS', category: 'comida', total: 13500000 }],
      finalTransfers: [
        { from: 'b', to: 'f', currency: 'ARS', amount_cents: 4500000, status: 'pagada' },
        { from: 'j', to: 'f', currency: 'ARS', amount_cents: 4500000, status: 'pendiente' },
      ],
    });
    const logo = 'data:image/png;base64,' + readFileSync(join(__dirname, '../../../../public/brand/logo.png')).toString('base64');
    const doc = renderPdf(report, { logoDataUrl: logo, version: '0.5.0', generatedOn: '2027-01-18' });
    const out = doc.output('arraybuffer');
    const text = Buffer.from(out).toString('latin1');
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    for (const s of ['Bariloche 2027', 'Barbi', 'Pendiente', 'Pagada', 'flor.mp', 'Hecho con Garpa Amigo', 'por Flor', 'v0.5.0']) {
      expect(text).toContain(s);
    }
    if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, Buffer.from(out));
  });
});
