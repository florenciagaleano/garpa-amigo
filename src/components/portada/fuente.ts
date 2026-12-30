import { Outfit } from 'next/font/google';

/** Tipografía de los títulos (la más parecida a las letras del logo). next/font la aloja en el sitio. */
export const fuenteTitulos = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' });
