import { describe, expect, it } from 'vitest';
import { byTask, orderTask, type TaskOrder } from './task';

const order = (over: Partial<TaskOrder> = {}): TaskOrder => ({
  kind: 'bagasi',
  status: 'accepted',
  paymentStatus: 'unpaid',
  paymentDue: 'after_handover',
  hasProof: false,
  cancelRequestedAt: null,
  holdExpiresAt: null,
  deadline: '2027-01-02',
  ...over,
});

describe('orderTask', () => {
  it('gives each step to the side that has to act', () => {
    const who = (over: Partial<TaskOrder>) => [orderTask(order(over), 'buyer')?.mine, orderTask(order(over), 'provider')?.mine];
    expect(who({ status: 'requested' })).toEqual([false, true]);
    expect(who({ status: 'accepted' })).toEqual([true, false]); // Bagasi: the buyer drops off
    expect(who({ status: 'accepted', kind: 'barang' })).toEqual([false, true]); // Barang: the provider buys
    expect(who({ status: 'dropped_off' })).toEqual([false, true]);
    expect(who({ status: 'weighed', paymentStatus: 'paid' })).toEqual([false, true]);
    expect(who({ status: 'shipped', paymentStatus: 'paid' })).toEqual([true, false]);
  });

  it('asks for payment only once it is due, and hands it to the provider when proof is in', () => {
    expect(orderTask(order({ status: 'dropped_off' }), 'buyer')?.text).toBe('Menunggu ditimbang');
    expect(orderTask(order({ status: 'weighed' }), 'buyer')).toEqual({ mine: true, text: 'Bayar sekarang' });
    expect(orderTask(order({ status: 'weighed', paymentDue: 'after_shipping' }), 'buyer')?.mine).toBe(false);
    expect(orderTask(order({ status: 'weighed', hasProof: true }), 'buyer')?.mine).toBe(false);
    expect(orderTask(order({ status: 'weighed', hasProof: true }), 'provider')).toEqual({ mine: true, text: 'Cek bukti bayar' });
    expect(orderTask(order({ status: 'weighed' }), 'provider')?.text).toBe('Siap dikirim, belum lunas');
    expect(orderTask(order({ status: 'delivered' }), 'buyer')?.mine).toBe(true); // delivered but never paid
  });

  it('puts a late cancellation with the provider and leaves nothing on ended orders', () => {
    const late = order({ cancelRequestedAt: new Date() });
    expect(orderTask(late, 'provider')).toEqual({ mine: true, text: 'Jawab permintaan batal' });
    expect(orderTask(late, 'buyer')?.mine).toBe(false);
    for (const status of ['declined', 'cancelled', 'expired'] as const)
      for (const side of ['buyer', 'provider'] as const) expect(orderTask(order({ status, hasProof: true, cancelRequestedAt: new Date() }), side)).toBeNull();
    expect(orderTask(order({ status: 'delivered', paymentStatus: 'paid' }), 'provider')).toBeNull();
  });
});

describe('byTask', () => {
  it('lists requests that run out first, then the other tasks, then what waits', () => {
    const o = (id: string, over: Partial<TaskOrder>) => ({ id, ...order(over) });
    const list = [
      o('wait', { status: 'accepted' }),
      o('weigh', { status: 'dropped_off' }),
      o('later', { status: 'requested', holdExpiresAt: '2027-01-01T10:00:00Z' }),
      o('soon', { status: 'requested', holdExpiresAt: '2027-01-01T08:00:00Z' }),
    ];
    const r = byTask(list, 'provider');
    expect(r.mine.map((x) => x.id)).toEqual(['soon', 'later', 'weigh']);
    expect(r.waiting.map((x) => x.id)).toEqual(['wait']);
  });
});
