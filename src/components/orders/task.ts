import { formatDateShort, formatDateTime } from '@/components/listing/format';
import { isOpen, paymentIsDue, type OrderStatus, type PaymentStatus, type TripKind } from '@/lib/domain/orders';

export type Side = 'buyer' | 'provider';
/** `mine`: the reader has to do something. Otherwise the text says who or what the order waits for. */
export type Task = { mine: boolean; text: string };

export type TaskOrder = {
  kind: TripKind;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentDue: 'after_handover' | 'after_shipping';
  /** The buyer sent a proof or a payment note. */
  hasProof: boolean;
  cancelRequestedAt: Date | string | null;
  holdExpiresAt: Date | string | null;
  /** Last day to drop off (Bagasi) or order (Barang), YYYY-MM-DD. */
  deadline: string;
};

/**
 * What happens next on an order, for one side of it. The one place that decides this: the home page, the order list, the
 * dashboard and Trip saya all show it, so they never disagree. Null when nothing is left to do or wait for.
 */
export function orderTask(o: TaskOrder, side: Side): Task | null {
  const mine = (text: string): Task => ({ mine: true, text });
  const wait = (text: string): Task => ({ mine: false, text });
  const unpaid = o.paymentStatus === 'unpaid' && paymentIsDue(o.kind, o.paymentDue, o.status);

  if (side === 'buyer') {
    if (o.status === 'requested') return wait('Menunggu jawaban penyedia');
    if (o.cancelRequestedAt && isOpen(o.status)) return wait('Menunggu persetujuan batal');
    if (unpaid) return o.hasProof ? wait('Penyedia mengecek pembayaran') : mine('Bayar sekarang');
    if (o.status === 'accepted') return o.kind === 'bagasi' ? mine(`Serahkan titipan sebelum ${formatDateShort(o.deadline)}`) : wait('Penyedia membelikan barang');
    if (o.status === 'dropped_off') return wait('Menunggu ditimbang');
    if (o.status === 'weighed' || o.status === 'bought') return wait('Menunggu dikirim');
    if (o.status === 'shipped') return mine('Konfirmasi kalau sudah sampai');
    return null;
  }

  if (o.cancelRequestedAt && isOpen(o.status)) return mine('Jawab permintaan batal');
  if (o.status === 'requested') return mine(o.holdExpiresAt ? `Jawab sebelum ${formatDateTime(o.holdExpiresAt)}` : 'Jawab request');
  if (!['declined', 'cancelled', 'expired'].includes(o.status) && o.paymentStatus === 'unpaid' && o.hasProof) return mine('Cek bukti bayar');
  if (o.status === 'accepted') return o.kind === 'bagasi' ? wait('Menunggu titipan diserahkan') : mine('Beli barang');
  if (o.status === 'dropped_off') return mine('Timbang titipan');
  if (o.status === 'weighed' || o.status === 'bought') return mine(unpaid ? 'Siap dikirim, belum lunas' : 'Siap dikirim');
  if (unpaid) return wait('Menunggu pembayaran klien');
  if (o.status === 'shipped') return wait('Dalam perjalanan');
  return null;
}

/** Splits orders into what waits on the reader (answers with a time limit first) and the rest, keeping the order given. */
export function byTask<T extends TaskOrder>(orders: T[], side: Side) {
  const rows = orders.map((order) => ({ order, task: orderTask(order, side) }));
  const limit = (o: T) => (side === 'provider' && o.status === 'requested' && o.holdExpiresAt ? new Date(o.holdExpiresAt).getTime() : Infinity);
  const mine = rows
    .map((r, i) => ({ ...r, i }))
    .filter((r) => r.task?.mine)
    .sort((a, b) => (limit(a.order) === limit(b.order) ? a.i - b.i : limit(a.order) - limit(b.order)))
    .map((r) => r.order);
  return { mine, waiting: rows.filter((r) => !r.task?.mine).map((r) => r.order) };
}
