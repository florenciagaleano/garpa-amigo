import type { MetadataRoute } from 'next';
import { SITIO } from '@/lib/seo';

// Los grupos no se bloquean acá a propósito: Google tiene que poder leer su "noindex" (next.config.ts).
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITIO}/sitemap.xml` };
}
