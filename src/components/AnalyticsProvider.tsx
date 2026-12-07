'use client';

import { useEffect } from 'react';
import { initAnalytics } from '@/lib/analytics';

export function AnalyticsProvider() {
  useEffect(() => {
    try {
      initAnalytics();
    } catch {
      // Si faltan variables, la app sigue funcionando sin analítica.
    }
  }, []);
  return null;
}
