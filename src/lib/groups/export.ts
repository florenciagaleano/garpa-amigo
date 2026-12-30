'use client';

import { track } from '../analytics';
import { todayInBuenosAires } from '../calc/dates';
import { APP_VERSION } from '../env';
import { loadExpensesForExport } from './api';
import { buildCsv, buildReport, fileSlug, type ReportInput } from './report';

/** Lo que hace falta para armar el informe, salvo los gastos (que se bajan acá). */
export type ExportSource = Omit<ReportInput, 'expenses'> & { groupId: string };

async function report(src: ExportSource) {
  const expenses = await loadExpensesForExport(src.groupId);
  return buildReport({ ...src, expenses });
}

async function logoDataUrl(): Promise<string | null> {
  try {
    const blob = await (await fetch('/brand/logo.png')).blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(typeof r.result === 'string' ? r.result : null);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * En el celular abre el menú de compartir (para mandarlo directo por WhatsApp);
 * en la compu, o si no se puede compartir, lo descarga.
 */
async function deliver(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  const phone = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  if (phone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // la persona cerró el menú
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function exportPdf(src: ExportSource) {
  // La librería de PDF se baja solo cuando alguien la usa (la app sigue liviana).
  const [{ renderPdf }, r, logo] = await Promise.all([import('./pdf'), report(src), logoDataUrl()]);
  const doc = renderPdf(r, { logoDataUrl: logo, version: APP_VERSION, generatedOn: todayInBuenosAires() });
  await deliver(doc.output('blob'), `${fileSlug(r.title)}.pdf`);
  track({ name: 'pdf_descargado' });
}

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function exportXlsx(src: ExportSource) {
  const [{ buildXlsx }, r] = await Promise.all([import('./xlsx'), report(src)]);
  await deliver(new Blob([buildXlsx(r)], { type: XLSX_TYPE }), `${fileSlug(r.title)}.xlsx`);
}

export async function exportCsv(src: ExportSource) {
  const r = await report(src);
  await deliver(new Blob([buildCsv(r)], { type: 'text/csv;charset=utf-8' }), `${fileSlug(r.title)}.csv`);
}
