import { describe, expect, it } from 'vitest';
import { formatDate, formatMoney, parseMoney, todayInBuenosAires } from '..';

describe('formatMoney', () => {
  it('formato argentino de pesos', () => {
    expect(formatMoney(2500050, 'ARS')).toBe('$ 25.000,50');
    expect(formatMoney(150000, 'ARS')).toBe('$ 1.500');
    expect(formatMoney(5, 'ARS')).toBe('$ 0,05');
    expect(formatMoney(0, 'ARS')).toBe('$ 0');
    expect(formatMoney(123456789012, 'ARS')).toBe('$ 1.234.567.890,12');
  });
  it('dólares', () => {
    expect(formatMoney(10000, 'USD')).toBe('US$ 100');
    expect(formatMoney(10050, 'USD')).toBe('US$ 100,50');
  });
  it('negativos y decimales forzados', () => {
    expect(formatMoney(-150000, 'ARS')).toBe('-$ 1.500');
    expect(formatMoney(10000, 'USD', { alwaysDecimals: true })).toBe('US$ 100,00');
  });
  it('rechaza decimales flotantes', () => {
    expect(() => formatMoney(10.5, 'ARS')).toThrow();
  });
});

describe('parseMoney', () => {
  it.each([
    ['25.000,50', 2500050],
    ['25000,5', 2500050],
    ['1.500', 150000],
    ['1500', 150000],
    ['12.5', 1250],
    ['12.50', 1250],
    ['$ 3.000', 300000],
    ['US$ 100', 10000],
    [',50', 50],
    ['1.234.567', 123456700],
  ])('"%s" → %i centavos', (input, cents) => {
    expect(parseMoney(input)).toBe(cents);
  });

  it.each(['', 'abc', '1,2,3', '12,345', '1.50.0', '-100', '12.3456'])('"%s" no es válido', (input) => {
    expect(parseMoney(input)).toBeNull();
  });
});

describe('fechas', () => {
  it('dd/mm/aaaa', () => {
    expect(formatDate('2026-12-07')).toBe('07/12/2026');
  });
  it('"hoy" es en hora de Buenos Aires (UTC−3)', () => {
    // 7/12 a las 01:30 UTC = 6/12 22:30 en Buenos Aires
    expect(todayInBuenosAires(new Date('2026-12-07T01:30:00Z'))).toBe('2026-12-06');
    expect(todayInBuenosAires(new Date('2026-12-07T03:30:00Z'))).toBe('2026-12-07');
  });
});
