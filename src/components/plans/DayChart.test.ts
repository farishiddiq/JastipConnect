import { describe, expect, it } from 'vitest';
import { axisTop, toBars } from './DayChart';

const days = (n: number) => Array.from({ length: n }, (_, i) => ({ day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), views: 1, requests: 0 }));

describe('views chart', () => {
  it('draws a bar per day up to a month, then whole weeks', () => {
    expect(toBars(days(30))).toHaveLength(30);
    const weeks = toBars(days(84));
    expect(weeks).toHaveLength(12);
    expect(weeks.every((w) => w.views === 7)).toBe(true);
    expect(weeks[0]).toMatchObject({ from: '2026-01-01', to: '2026-01-07' });
  });

  it('ends the axis on a round number with a whole middle', () => {
    expect([0, 1, 3, 9, 11, 29, 38, 101, 850].map(axisTop)).toEqual([2, 2, 4, 10, 20, 30, 40, 200, 1000]);
  });
});
