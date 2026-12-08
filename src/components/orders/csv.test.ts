import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from './csv';

describe('order sheet CSV', () => {
  it('neutralises formula cells', () => {
    for (const s of ['=HYPERLINK("x")', '+62812', '-1', '@SUM(A1)']) expect(csvCell(s).replace(/^"/, '').startsWith("'")).toBe(true);
    expect(csvCell('Jl. Melati')).toBe('Jl. Melati');
  });
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(toCsv(['a', 'b'], [[1, null]])).toBe('a,b\r\n1,');
  });
});
