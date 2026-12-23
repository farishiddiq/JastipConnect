import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  adminAuditFn,
  adminLeadsFn,
  adminNumbersFn,
  adminReportsFn,
  adminTicketsFn,
  adminUsersFn,
  blockUserFn,
  removeTripFn,
  restoreTripFn,
  reviewTicketFn,
  setReportStatusFn,
  unblockUserFn,
} from '@/backend/admin/functions';
import { Mail, MessageCircle, Ticket } from 'lucide-react';
import { formatDate, formatDateTime, formatIdr } from '@/components/layout/format';
import { waDigits } from '@/components/listing/format';
import { initials } from '@/lib/utils';
import { RouteLine } from '@/components/listing/TripCard';
import { useIsMobile } from '@/hooks/useIsMobile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form';
import { Badge, Tabs } from '@/components/ui/misc';
import { askReason, Empty, Table, useAdminAction } from './shared';

/** All reports on one page, open and resolved (backlog 4.6), with the moderation actions next to each. */
export function ReportsPanel() {
  const q = useQuery({ queryKey: ['admin', 'reports'], queryFn: () => adminReportsFn() });
  const mobile = useIsMobile();
  const [tab, setTab] = React.useState<'open' | 'resolved'>('open');
  const setStatus = useAdminAction((d: { reportId: string; status: 'open' | 'resolved' }) => setReportStatusFn({ data: d }));
  const remove = useAdminAction((d: { tripId: string; reason: string }) => removeTripFn({ data: d }), 'Listing dihapus.');
  const restore = useAdminAction((tripId: string) => restoreTripFn({ data: { tripId } }), 'Listing dipulihkan.');
  const block = useAdminAction((d: { userId: string; reason: string }) => blockUserFn({ data: d }), 'Akun diblokir.');
  const unblock = useAdminAction((userId: string) => unblockUserFn({ data: { userId } }), 'Blokir dibuka.');
  const list = (q.data ?? []).filter((r) => r.status === tab);
  const count = (s: string) => (q.data ?? []).filter((r) => r.status === s).length;
  return (
    <div className="space-y-4">
      <Tabs
        label="Status laporan"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'open', label: 'Terbuka', count: count('open') },
          { value: 'resolved', label: 'Selesai', count: count('resolved') },
        ]}
        className="sm:max-w-sm"
      />
      {!list.length ? (
        <Empty>Tidak ada laporan.</Empty>
      ) : mobile ? (
        <ul className="space-y-3">
          {list.map((r) => (
            <li key={r.id} className="rounded-2xl bg-white p-4 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="muted">{r.targetType === 'trip' ? 'Listing' : r.targetType === 'user' ? 'Pengguna' : 'Order'}</Badge>
                <span className="text-right text-sm text-slate-500">
                  {r.reporterName} · {formatDateTime(r.createdAt)}
                </span>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-teal-700">
                {r.target.link ? (
                  <a href={r.target.link} target="_blank" rel="noreferrer">
                    {r.target.label}
                  </a>
                ) : (
                  r.target.label
                )}
                {r.target.removed && <span className="ml-1 text-xs text-red-600">(dihapus)</span>}
                {r.target.blocked && <span className="ml-1 text-xs text-red-600">(diblokir)</span>}
              </p>
              <div className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
                <p className="font-semibold text-navy">{r.reason}</p>
                {r.note && <p className="mt-0.5 whitespace-pre-line text-slate-600">{r.note}</p>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 [&>*]:min-w-0 [&>*]:grow [&>*]:basis-[45%]">
                  {r.target.tripId &&
                    (r.target.removed ? (
                      <Button size="sm" variant="outline" onClick={() => restore.mutate(r.target.tripId!)}>
                        Pulihkan listing
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructive-outline"
                        onClick={() => {
                          const reason = askReason('Alasan menghapus listing (dikirim ke penyedia):');
                          if (reason) remove.mutate({ tripId: r.target.tripId!, reason });
                        }}
                      >
                        Hapus listing
                      </Button>
                    ))}
                  {r.target.userId &&
                    (r.target.blocked ? (
                      <Button size="sm" variant="outline" onClick={() => unblock.mutate(r.target.userId!)}>
                        Buka blokir
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructive-outline"
                        onClick={() => {
                          const reason = askReason(`Alasan memblokir ${r.target.userName ?? 'akun ini'}:`);
                          if (reason) block.mutate({ userId: r.target.userId!, reason });
                        }}
                      >
                        Blokir {r.target.userName}
                      </Button>
                    ))}
                  <Button size="sm" variant="outline" className="!basis-full" onClick={() => setStatus.mutate({ reportId: r.id, status: r.status === 'open' ? 'resolved' : 'open' })}>
                    {r.status === 'open' ? 'Tandai selesai' : 'Buka lagi'}
                  </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Table head={['Waktu', 'Pelapor', 'Tentang', 'Alasan', 'Tindakan']}>
          {list.map((r) => (
            <tr key={r.id}>
              <td className="whitespace-nowrap text-slate-500">{formatDateTime(r.createdAt)}</td>
              <td>{r.reporterName}</td>
              <td>
                <Badge tone="muted">{r.targetType === 'trip' ? 'Listing' : r.targetType === 'user' ? 'Pengguna' : 'Order'}</Badge>{' '}
                {r.target.link ? (
                  <a href={r.target.link} className="font-semibold text-teal-700 hover:underline" target="_blank" rel="noreferrer">
                    {r.target.label}
                  </a>
                ) : (
                  r.target.label
                )}
                {r.target.removed && <span className="ml-1 text-xs text-red-600">(dihapus)</span>}
                {r.target.blocked && <span className="ml-1 text-xs text-red-600">(diblokir)</span>}
              </td>
              <td>
                <span className="font-semibold">{r.reason}</span>
                {r.note && <p className="whitespace-pre-line text-slate-600">{r.note}</p>}
              </td>
              <td>
                <div className="flex flex-wrap gap-1.5">
                  {r.target.tripId &&
                    (r.target.removed ? (
                      <Button size="sm" variant="outline" onClick={() => restore.mutate(r.target.tripId!)}>
                        Pulihkan listing
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructive-outline"
                        onClick={() => {
                          const reason = askReason('Alasan menghapus listing (dikirim ke penyedia):');
                          if (reason) remove.mutate({ tripId: r.target.tripId!, reason });
                        }}
                      >
                        Hapus listing
                      </Button>
                    ))}
                  {r.target.userId &&
                    (r.target.blocked ? (
                      <Button size="sm" variant="outline" onClick={() => unblock.mutate(r.target.userId!)}>
                        Buka blokir
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructive-outline"
                        onClick={() => {
                          const reason = askReason(`Alasan memblokir ${r.target.userName ?? 'akun ini'}:`);
                          if (reason) block.mutate({ userId: r.target.userId!, reason });
                        }}
                      >
                        Blokir {r.target.userName}
                      </Button>
                    ))}
                  <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ reportId: r.id, status: r.status === 'open' ? 'resolved' : 'open' })}>
                    {r.status === 'open' ? 'Tandai selesai' : 'Buka lagi'}
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

/** Find an account and block or unblock it. */
export function UsersPanel() {
  const [q, setQ] = React.useState('');
  const [search, setSearch] = React.useState('');
  const mobile = useIsMobile();
  const users = useQuery({ queryKey: ['admin', 'users', search], queryFn: () => adminUsersFn({ data: { q: search } }) });
  const block = useAdminAction((d: { userId: string; reason: string }) => blockUserFn({ data: d }), 'Akun diblokir.');
  const unblock = useAdminAction((userId: string) => unblockUserFn({ data: { userId } }), 'Blokir dibuka.');
  return (
    <div className="space-y-4">
      <form
        className="flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <label htmlFor="admin-user-q" className="sr-only">
          Cari pengguna
        </label>
        <Input id="admin-user-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nama, email atau nomor" />
        <Button type="submit" variant="outline">
          Cari
        </Button>
      </form>
      {mobile ? (
        <ul className="divide-y divide-border rounded-2xl bg-white px-4 shadow-card">
          {(users.data ?? []).map((u) => (
            <li key={u.id} className="flex justify-between gap-3 py-3">
              <div className="min-w-0 text-sm text-slate-500">
                <p className="font-semibold text-navy">{u.name}</p>
                {u.role === 'admin' && <Badge tone="neutral">Admin</Badge>}
                <p>
                  {u.city && `${u.city} · `}
                  {formatDate(u.createdAt)}
                </p>
                <p className="mt-0.5 break-all leading-[18px]">{u.email ?? '-'}</p>
                {u.phone && <p className="num leading-[18px]">{u.phone}</p>}
                {u.blockedAt && !u.deletedAt && u.blockedReason && <p className="mt-1 text-xs text-red-600">{u.blockedReason}</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end justify-between gap-2 py-1">
                <Badge tone={u.deletedAt ? 'muted' : u.blockedAt ? 'red' : 'teal'}>{u.deletedAt ? 'Dihapus' : u.blockedAt ? 'Diblokir' : 'Aktif'}</Badge>
              {!u.deletedAt &&
                (u.blockedAt ? (
                  <Button size="sm" variant="outline" onClick={() => unblock.mutate(u.id)}>
                    Buka blokir
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    onClick={() => {
                      const reason = askReason(`Alasan memblokir ${u.name}:`);
                      if (reason) block.mutate({ userId: u.id, reason });
                    }}
                  >
                    Blokir
                  </Button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : (
      <Table head={['Nama', 'Kontak', 'Bergabung', 'Status', '']}>
        {(users.data ?? []).map((u) => (
          <tr key={u.id}>
            <td>
              <span className="font-semibold">{u.name}</span> {u.role === 'admin' && <Badge tone="neutral">Admin</Badge>}
              {u.city && <p className="text-xs text-slate-500">{u.city}</p>}
            </td>
            <td className="text-slate-600">
              {u.email ?? '-'}
              <br />
              {u.phone ?? ''}
            </td>
            <td className="whitespace-nowrap text-slate-500">{formatDate(u.createdAt)}</td>
            <td>
              {u.deletedAt ? (
                <Badge tone="muted">Dihapus</Badge>
              ) : u.blockedAt ? (
                <span>
                  <Badge tone="red">Diblokir</Badge>
                  <p className="text-xs text-slate-500">{u.blockedReason}</p>
                </span>
              ) : (
                <Badge tone="teal">Aktif</Badge>
              )}
            </td>
            <td>
              {!u.deletedAt &&
                (u.blockedAt ? (
                  <Button size="sm" variant="outline" onClick={() => unblock.mutate(u.id)}>
                    Buka blokir
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    onClick={() => {
                      const reason = askReason(`Alasan memblokir ${u.name}:`);
                      if (reason) block.mutate({ userId: u.id, reason });
                    }}
                  >
                    Blokir
                  </Button>
                ))}
            </td>
          </tr>
        ))}
      </Table>
      )}
    </div>
  );
}

/** Ticket proofs waiting for review (kept feature). Approval is a badge, not a guarantee (terms, section 2). */
export function TicketsPanel() {
  const q = useQuery({ queryKey: ['admin', 'tickets'], queryFn: () => adminTicketsFn() });
  const review = useAdminAction((d: { tripId: string; approve: boolean; note: string | null }) => reviewTicketFn({ data: d }));
  const mobile = useIsMobile();
  if (q.data && !q.data.length) return <Empty>Belum ada bukti tiket.</Empty>;
  if (mobile)
    return (
      <ul className="space-y-3">
        {(q.data ?? []).map((t) => (
          <li key={t.id} className="rounded-2xl bg-white p-4 shadow-card">
            <div className="flex items-center gap-3">
              {/* The tile opens the proof. */}
              {t.proofUrl ? (
                <a href={t.proofUrl} target="_blank" rel="noreferrer" className="shrink-0">
                  <img src={t.proofUrl} alt={`Bukti tiket ${t.code}`} className="h-12 w-12 rounded-xl bg-teal-50 object-cover" />
                </a>
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Ticket className="h-6 w-6" aria-hidden />
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-navy">{t.title}</p>
                <p className="mt-0.5 truncate text-sm text-slate-500">
                  {t.code} · {t.ownerName} · {formatDate(t.departureDate)}
                </p>
              </div>
            </div>
            <RouteLine from={t.originCity} to={t.destinationCity} className="mt-3 rounded-xl bg-slate-50 p-3" />
            {t.ticketNote && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{t.ticketNote}</p>}
            <div className="mt-3 flex items-center justify-between gap-2">
              <Badge tone={t.ticketStatus === 'approved' ? 'teal' : t.ticketStatus === 'rejected' ? 'red' : 'amber'}>
                {t.ticketStatus === 'approved' ? 'Disetujui' : t.ticketStatus === 'rejected' ? 'Ditolak' : 'Menunggu'}
              </Badge>
              <div className="flex gap-2">
              {t.ticketStatus !== 'approved' && (
                <Button size="sm" onClick={() => review.mutate({ tripId: t.id, approve: true, note: null })}>
                  Setujui
                </Button>
              )}
              {t.ticketStatus !== 'rejected' && (
                <Button
                  size="sm"
                  variant="destructive-outline"
                  onClick={() => {
                    const note = askReason('Alasan menolak (dikirim ke penyedia):');
                    if (note) review.mutate({ tripId: t.id, approve: false, note });
                  }}
                >
                  Tolak
                </Button>
              )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    );
  return (
    <Table head={['Trip', 'Penyedia', 'Berangkat', 'Bukti', 'Status', '']}>
      {(q.data ?? []).map((t) => (
        <tr key={t.id}>
          <td>
            <span className="font-semibold">{t.title}</span>
            <p className="text-xs text-slate-500">
              {t.code} · {t.originCity} → {t.destinationCity}
            </p>
          </td>
          <td>{t.ownerName}</td>
          <td className="whitespace-nowrap">{formatDate(t.departureDate)}</td>
          <td>
            {t.proofUrl && (
              <a href={t.proofUrl} target="_blank" rel="noreferrer">
                <img src={t.proofUrl} alt={`Bukti tiket ${t.code}`} className="h-16 w-24 rounded-lg object-cover" />
              </a>
            )}
          </td>
          <td>
            <Badge tone={t.ticketStatus === 'approved' ? 'teal' : t.ticketStatus === 'rejected' ? 'red' : 'amber'}>
              {t.ticketStatus === 'approved' ? 'Disetujui' : t.ticketStatus === 'rejected' ? 'Ditolak' : 'Menunggu'}
            </Badge>
            {t.ticketNote && <p className="text-xs text-slate-500">{t.ticketNote}</p>}
          </td>
          <td>
            <div className="flex flex-wrap gap-1.5">
              {t.ticketStatus !== 'approved' && (
                <Button size="sm" onClick={() => review.mutate({ tripId: t.id, approve: true, note: null })}>
                  Setujui
                </Button>
              )}
              {t.ticketStatus !== 'rejected' && (
                <Button
                  size="sm"
                  variant="destructive-outline"
                  onClick={() => {
                    const note = askReason('Alasan menolak (dikirim ke penyedia):');
                    if (note) review.mutate({ tripId: t.id, approve: false, note });
                  }}
                >
                  Tolak
                </Button>
              )}
            </div>
          </td>
        </tr>
      ))}
    </Table>
  );
}

export function LeadsPanel() {
  const q = useQuery({ queryKey: ['admin', 'leads'], queryFn: () => adminLeadsFn() });
  const mobile = useIsMobile();
  if (q.data && !q.data.length) return <Empty>Belum ada pengajuan kerja sama.</Empty>;
  if (mobile)
    return (
      <ul className="space-y-3">
        {(q.data ?? []).map((l) => {
          const mail = l.contact.includes('@');
          const [date, time] = formatDateTime(l.createdAt).split(', ');
          return (
            <li key={l.id} className="rounded-2xl bg-white p-4 shadow-card">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-800">{initials(l.company)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-navy">{l.company}</p>
                  <p className="text-sm text-slate-500">
                    {l.contactName}
                    {time && ` · ${time}`}
                  </p>
                </div>
                <span className="shrink-0 pt-0.5 text-xs text-slate-500">{date.replace(/ \d{4}$/, '')}</span>
              </div>
              {l.message && <p className="mt-3 whitespace-pre-line rounded-r-xl border-l-[3px] border-teal-500 bg-slate-50 px-3 py-3 text-sm leading-[21px] text-navy">{l.message}</p>}
              <Button asChild variant="outline" className="mt-3 w-full text-teal-700">
                <a href={mail ? `mailto:${l.contact}` : `https://wa.me/${waDigits(l.contact)}`} target="_blank" rel="noreferrer noopener">
                  {mail ? <Mail /> : <MessageCircle />}
                  <span className="truncate">
                    {mail ? 'Email' : 'WhatsApp'} {l.contact}
                  </span>
                </a>
              </Button>
            </li>
          );
        })}
      </ul>
    );
  return (
    <Table head={['Waktu', 'Perusahaan', 'Kontak', 'Pesan']}>
      {(q.data ?? []).map((l) => (
        <tr key={l.id}>
          <td className="whitespace-nowrap text-slate-500">{formatDateTime(l.createdAt)}</td>
          <td className="font-semibold">{l.company}</td>
          <td>
            {l.contactName}
            <p className="text-slate-600">{l.contact}</p>
          </td>
          <td className="whitespace-pre-line text-slate-600">{l.message ?? '-'}</td>
        </tr>
      ))}
    </Table>
  );
}

/** Column names short enough for a phone. */
const SHORT = { sign_up: 'Daftar', trip_created: 'Trip', listing_viewed: 'Lihat', share_clicked: 'Bagi', request_created: 'Minta', request_accepted: 'Terima', order_delivered: 'Tiba' } as const;
const EVENTS = ['sign_up', 'trip_created', 'listing_viewed', 'share_clicked', 'request_created', 'request_accepted', 'order_delivered'] as const;

/** Revenue by month and the usage numbers of backlog 4.13 (no personal data). */
export function NumbersPanel() {
  const q = useQuery({ queryKey: ['admin', 'numbers'], queryFn: () => adminNumbersFn() });
  const mobile = useIsMobile();
  if (!q.data) return null;
  const name = (e: (typeof EVENTS)[number]) => (mobile ? SHORT[e] : e);
  const { revenue, usage } = q.data;
  const days = [...new Set(usage.perDay.map((d) => String(d.day)))];
  const cell = (day: string, name: string) => usage.perDay.find((d) => String(d.day) === day && d.name === name)?.count ?? 0;
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-2 font-bold text-navy">Penyedia</h2>
        <div className="grid max-w-md grid-cols-2 gap-3">
          <Stat label="Sudah pasang trip pertama" value={usage.providers.firstTrip} />
          <Stat label="Sudah pasang trip kedua" value={usage.providers.secondTrip} />
        </div>
      </section>
      <section>
        <h2 className="mb-2 font-bold text-navy">Kejadian per hari (30 hari)</h2>
        {days.length ? (
          <Table dense head={['Hari', ...EVENTS.map(name)]}>
            {days.map((d) => (
              <tr key={d}>
                <td className="whitespace-nowrap">{mobile ? formatDate(d).replace(/ \d{4}$/, '') : formatDate(d)}</td>
                {EVENTS.map((e) => (
                  <td key={e} className="num">
                    {cell(d, e)}
                  </td>
                ))}
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Belum ada kejadian.</Empty>
        )}
      </section>
      <section>
        <h2 className="mb-2 font-bold text-navy">Per trip</h2>
        {usage.perTrip.length ? (
          <Table dense head={['Trip', ...EVENTS.filter((e) => e !== 'sign_up').map(name)]}>
            {usage.perTrip.slice(0, 50).map((t) => (
              <tr key={t.id}>
                <td>
                  <span className="font-semibold">{t.title}</span> <span className="text-xs text-slate-500 max-md:block">{t.code}</span>
                </td>
                {EVENTS.filter((e) => e !== 'sign_up').map((e) => (
                  <td key={e} className="num">
                    {t.counts[e] ?? 0}
                  </td>
                ))}
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Belum ada kejadian per trip.</Empty>
        )}
      </section>
      <section>
        <h2 className="mb-2 font-bold text-navy">Pendapatan paket per bulan</h2>
        {revenue.length ? (
          <Table head={['Bulan', 'Pembelian', 'Total']}>
            {revenue.map((r) => (
              <tr key={r.month}>
                <td>{r.month}</td>
                <td className="num">{r.count}</td>
                <td className="num font-semibold">{formatIdr(r.total)}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Belum ada pembelian.</Empty>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-card max-md:flex max-md:flex-col max-md:justify-between">
      <p className="text-xs font-semibold text-slate-500 max-md:text-sm">{label}</p>
      <p className="num mt-1 text-2xl font-extrabold text-navy">{value}</p>
    </div>
  );
}

export function AuditPanel() {
  const q = useQuery({ queryKey: ['admin', 'audit'], queryFn: () => adminAuditFn() });
  const mobile = useIsMobile();
  if (!mobile && q.data && !q.data.length) return <Empty>Belum ada catatan.</Empty>;
  if (q.data && !q.data.length)
    return (
      <div className="overflow-hidden rounded-2xl bg-white text-sm shadow-card">
        <p className="flex justify-between border-b border-border bg-slate-50 px-4 py-4 font-semibold text-slate-500" aria-hidden>
          {['Waktu', 'Oleh', 'Tindakan', 'Sasaran', 'Data'].map((h) => (
            <span key={h}>{h}</span>
          ))}
        </p>
        <p className="py-6 text-center text-slate-500">Belum ada catatan.</p>
      </div>
    );
  return (
    <Table head={['Waktu', 'Oleh', 'Tindakan', 'Sasaran', 'Data']}>
      {(q.data ?? []).map((a) => (
        <tr key={a.id}>
          <td className="whitespace-nowrap text-slate-500">{formatDateTime(a.at)}</td>
          <td>{a.actorName ?? '-'}</td>
          <td className="font-mono text-xs">{a.action}</td>
          <td className="text-xs text-slate-500">
            {a.targetType} {a.targetId?.slice(0, 8)}
          </td>
          <td className="max-w-xs break-all font-mono text-xs text-slate-500">{a.data}</td>
        </tr>
      ))}
    </Table>
  );
}
