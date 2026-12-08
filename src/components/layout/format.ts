/** Display helpers for the platform screens (Indonesian locale). */
const LOCALE = 'id-ID';

export function formatIdr(amount: number) {
  return `Rp${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 }).format(amount)}`;
}

export function formatDate(value: Date | string) {
  const d = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: Date | string) {
  return new Date(value).toLocaleString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatRelative(value: Date | string) {
  const diff = Date.now() - new Date(value).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return 'baru saja';
  if (min < 60) return `${min} mnt lalu`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} hari lalu`;
  return new Date(value).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}
