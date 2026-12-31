// Tamaños en los que se revisa cada pantalla (en px de CSS). `barra`: alto de los botones de Android.
export interface Medida {
  nombre: string;
  tipo: 'celu' | 'acostado' | 'tablet' | 'compu';
  width: number;
  height: number;
  barra: number;
}

export const MEDIDAS: Medida[] = [
  { nombre: 'celu-320x568', tipo: 'celu', width: 320, height: 568, barra: 0 },
  { nombre: 'celu-360x640', tipo: 'celu', width: 360, height: 640, barra: 48 },
  { nombre: 'celu-360x780', tipo: 'celu', width: 360, height: 780, barra: 48 },
  { nombre: 'celu-384x832', tipo: 'celu', width: 384, height: 832, barra: 48 },
  { nombre: 'celu-412x915', tipo: 'celu', width: 412, height: 915, barra: 24 },
  { nombre: 'celu-acostado-780x360', tipo: 'acostado', width: 780, height: 360, barra: 0 },
  { nombre: 'tablet-768x1024', tipo: 'tablet', width: 768, height: 1024, barra: 24 },
  { nombre: 'tablet-acostada-1024x768', tipo: 'tablet', width: 1024, height: 768, barra: 24 },
  { nombre: 'compu-1280x720', tipo: 'compu', width: 1280, height: 720, barra: 0 },
  { nombre: 'compu-1366x768', tipo: 'compu', width: 1366, height: 768, barra: 0 },
  { nombre: 'compu-1440x900', tipo: 'compu', width: 1440, height: 900, barra: 0 },
  { nombre: 'compu-1920x1080', tipo: 'compu', width: 1920, height: 1080, barra: 0 },
  { nombre: 'compu-2560x1440', tipo: 'compu', width: 2560, height: 1440, barra: 0 },
];
