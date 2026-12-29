import type { MetadataRoute } from 'next';
import { RUTAS_PUBLICAS, SITIO } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  return RUTAS_PUBLICAS.map((r) => ({ url: `${SITIO}${r}` }));
}
