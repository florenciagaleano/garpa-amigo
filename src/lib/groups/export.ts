'use client';

import { track } from '../analytics';
import { todayInBuenosAires } from '../calc/dates';
import { APP_VERSION } from '../env';
import { isIos, isStandalone } from '../push/client';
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

function toFile(blob: Blob, filename: string) {
  return new File([blob], filename, { type: blob.type });
}

/** ¿Este celular puede mandar un PDF por WhatsApp y demás? En la compu se descarga y listo. */
export function canSharePdf(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia?.('(pointer: coarse)').matches) return false;
  return navigator.canShare?.({ files: [toFile(new Blob([], { type: 'application/pdf' }), 'resumen.pdf')] }) ?? false;
}

/** Abre el menú de compartir. Devuelve false si no se pudo (cerrar el menú cuenta como resuelto). */
async function share(blob: Blob, filename: string): Promise<boolean> {
  const file = toFile(blob, filename);
  if (!navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file], title: filename });
    return true;
  } catch (e) {
    return (e as Error).name === 'AbortError'; // la persona cerró el menú
  }
}

async function download(blob: Blob, filename: string) {
  // iPhone con la app instalada: las descargas no son confiables; "Guardar en Archivos" está en compartir.
  if (isIos() && isStandalone() && await share(blob, filename)) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function makePdf(src: ExportSource) {
  // La librería de PDF se baja solo cuando alguien la usa (la app sigue liviana).
  const [{ renderPdf }, r, logo] = await Promise.all([import('./pdf'), report(src), logoDataUrl()]);
  const doc = renderPdf(r, { logoDataUrl: logo, version: APP_VERSION, generatedOn: todayInBuenosAires() });
  return { blob: doc.output('blob'), filename: `${fileSlug(r.title)}.pdf` };
}

export async function exportPdf(src: ExportSource) {
  const { blob, filename } = await makePdf(src);
  await download(blob, filename);
  track({ name: 'pdf_descargado' });
}

/** Manda el PDF directo por WhatsApp o lo que elija. Si el celular no deja, lo descarga. */
export async function sharePdf(src: ExportSource) {
  const { blob, filename } = await makePdf(src);
  if (!(await share(blob, filename))) await download(blob, filename);
  track({ name: 'pdf_descargado' });
}

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function exportXlsx(src: ExportSource) {
  const [{ buildXlsx }, r] = await Promise.all([import('./xlsx'), report(src)]);
  await download(new Blob([buildXlsx(r)], { type: XLSX_TYPE }), `${fileSlug(r.title)}.xlsx`);
}

export async function exportCsv(src: ExportSource) {
  const r = await report(src);
  await download(new Blob([buildCsv(r)], { type: 'text/csv;charset=utf-8' }), `${fileSlug(r.title)}.csv`);
}
