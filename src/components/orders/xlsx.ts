/**
 * Excel export of the order sheet (kept feature). Every text cell is typed as text, so spreadsheet apps keep leading
 * zeros and long tracking numbers, and never run a buyer's words as a formula.
 */
import type { Row } from 'write-excel-file/browser';

export interface SheetColumn {
  header: string;
  /** Width in characters. */
  width: number;
}

export type SheetValue = string | number | { amount: number; currency: string } | null | undefined;

export function sheetData(columns: SheetColumn[], rows: SheetValue[][]): Row[] {
  const header: Row = columns.map((c) => ({ value: c.header, type: String, fontWeight: 'bold', backgroundColor: '#E2E8F0', alignVertical: 'top' }));
  const body: Row[] = rows.map((r) =>
    r.map((v) => {
      const cell = { alignVertical: 'top', wrap: true } as const;
      if (v == null || v === '') return null;
      if (typeof v === 'string') return { ...cell, type: String, value: v };
      if (typeof v === 'number') return { ...cell, type: Number, value: v };
      // A number, so the provider can sum the column; the currency is only how it is shown.
      return { ...cell, type: Number, value: v.amount, format: `${Number.isInteger(v.amount) ? '#,##0' : '#,##0.00'} "${v.currency}"` };
    }),
  );
  return [header, ...body];
}

export async function downloadXlsx(name: string, columns: SheetColumn[], rows: SheetValue[][]) {
  // Loaded on click, so the library is not part of the page bundle.
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  await writeXlsxFile(sheetData(columns, rows), { sheet: 'Order', columns, stickyRowsCount: 1 }).toFile(name);
}
