import { describe, expect, it } from 'vitest';
import { shouldClose } from '../sheet-drag';

describe('cerrar la hoja arrastrando', () => {
  it('se cierra si se baja más de un cuarto, aunque sea lento', () => {
    expect(shouldClose(160, 2000, 600)).toBe(true);
    expect(shouldClose(140, 2000, 600)).toBe(false);
  });
  it('se cierra con un tirón rápido', () => expect(shouldClose(60, 80, 600)).toBe(true));
  it('no se cierra con un toque ni arrastrando hacia arriba', () => {
    expect(shouldClose(10, 5, 600)).toBe(false);
    expect(shouldClose(-200, 50, 600)).toBe(false);
  });
});
