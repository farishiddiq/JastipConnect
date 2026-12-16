import { describe, expect, it } from 'vitest';
import { sheetData } from './xlsx';

const columns = [{ header: 'A', width: 10 }];
const cell = (v: Parameters<typeof sheetData>[1][number][number]) => sheetData(columns, [[v]])[1]![0];

describe('order sheet Excel', () => {
  it('keeps phone numbers, tracking numbers and formula-like text as text', () => {
    for (const s of ['+6281311112222', '004512345678901234', '=HYPERLINK("x")', '- pecah belah']) expect(cell(s)).toMatchObject({ type: String, value: s });
  });
  it('keeps weights and amounts as numbers', () => {
    expect(cell(2.5)).toMatchObject({ type: Number, value: 2.5 });
    expect(cell({ amount: 450000, currency: 'IDR' })).toMatchObject({ type: Number, value: 450000, format: '#,##0 "IDR"' });
    expect(cell({ amount: 12.5, currency: 'SGD' })).toMatchObject({ format: '#,##0.00 "SGD"' });
  });
  it('leaves empty cells empty', () => {
    for (const v of [null, undefined, '']) expect(cell(v)).toBeNull();
  });
});
