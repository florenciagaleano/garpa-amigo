'use client';

import { useEffect } from 'react';
import { saveExpense } from '@/lib/groups/api';
import { flushQueue, queuedExpenses } from '@/lib/offline/store';
import { notifyServer } from '@/lib/push/client';

/**
 * Registra el service worker (solo en producción) y sube los gastos cargados
 * sin señal apenas vuelve internet.
 */
export function OfflineSync() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    let running = false;
    async function sync() {
      if (running || !navigator.onLine || queuedExpenses().length === 0) return;
      running = true;
      try {
        const { sent } = await flushQueue(saveExpense);
        for (const p of sent) notifyServer('gasto_nuevo', p.id);
      } finally {
        running = false;
      }
    }
    void sync();
    window.addEventListener('online', sync);
    const timer = setInterval(sync, 60_000);
    return () => {
      window.removeEventListener('online', sync);
      clearInterval(timer);
    };
  }, []);
  return null;
}
