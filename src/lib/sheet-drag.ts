/**
 * ¿Se cierra la hoja al soltarla? Sí, si se arrastró más de un cuarto de su alto
 * o si fue un tirón corto y rápido hacia abajo.
 */
export function shouldClose(distance: number, ms: number, height: number): boolean {
  if (distance < 30) return false;
  return distance > height / 4 || distance / Math.max(ms, 1) > 0.5;
}
