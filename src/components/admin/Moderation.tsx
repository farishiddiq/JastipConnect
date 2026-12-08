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
import { formatDate, formatDateTime, formatIdr } from '@/components/layout/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form';
import { Badge, Tabs } from '@/components/ui/misc';
import { askReason, Empty, Table, useAdminAction } from './shared';

/** All reports on one page, open and resolved (backlog 4.6), with the moderation actions next to each. */
export function ReportsPanel() {
  const q = useQuery({ queryKey: ['admin', 'reports'], queryFn: () => adminReportsFn() });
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
      <Table head={['Nama', 'Kontak', 'Bergabung', 'Status', '']}>
        {(users.data ?? []).map((u) => (
          <tr key={u.id}>
            <td>
              <span className="font-semibold">{u.name}</span> {u.role === 'admin' && <Badge tone="navy">Admin</Badge>}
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
                    variant="destructive-outline"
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
    </div>
  );
}

/** Ticket proofs waiting for review (kept feature). Approval is a badge, not a guarantee (terms, section 2). */
export function TicketsPanel() {
  const q = useQuery({ queryKey: ['admin', 'tickets'], queryFn: () => adminTicketsFn() });
  const review = useAdminAction((d: { tripId: string; approve: boolean; note: string | null }) => reviewTicketFn({ data: d }));
  if (q.data && !q.data.length) return <Empty>Belum ada bukti tiket.</Empty>;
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
              <Button size="sm" variant="outline" onClick={() => review.mutate({ tripId: t.id, approve: true, note: null })} disabled={t.ticketStatus === 'approved'}>
                Setujui
              </Button>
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
            </div>
          </td>
        </tr>
      ))}
    </Table>
  );
}

export function LeadsPanel() {
  const q = useQuery({ queryKey: ['admin', 'leads'], queryFn: () => adminLeadsFn() });
  if (q.data && !q.data.length) return <Empty>Belum ada pengajuan kerja sama.</Empty>;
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

const EVENTS = ['sign_up', 'trip_created', 'listing_viewed', 'share_clicked', 'request_created', 'request_accepted', 'order_delivered'] as const;

/** Revenue by month and the usage numbers of backlog 4.13 (no personal data). */
export function NumbersPanel() {
  const q = useQuery({ queryKey: ['admin', 'numbers'], queryFn: () => adminNumbersFn() });
  if (!q.data) return null;
  const { revenue, usage } = q.data;
  const days = [...new Set(usage.perDay.map((d) => String(d.day)))];
  const cell = (day: string, name: string) => usage.perDay.find((d) => String(d.day) === day && d.name === name)?.count ?? 0;
  return (
    <div className="space-y-8">
      <section>
        <h3 className="mb-2 font-bold text-navy">Penyedia</h3>
        <div className="grid max-w-md grid-cols-2 gap-3">
          <Stat label="Sudah pasang trip pertama" value={usage.providers.firstTrip} />
          <Stat label="Sudah pasang trip kedua" value={usage.providers.secondTrip} />
        </div>
      </section>
      <section>
        <h3 className="mb-2 font-bold text-navy">Kejadian per hari (30 hari)</h3>
        {days.length ? (
          <Table head={['Hari', ...EVENTS]}>
            {days.map((d) => (
              <tr key={d}>
                <td className="whitespace-nowrap">{formatDate(d)}</td>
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
        <h3 className="mb-2 font-bold text-navy">Per trip</h3>
        {usage.perTrip.length ? (
          <Table head={['Trip', ...EVENTS.filter((e) => e !== 'sign_up')]}>
            {usage.perTrip.slice(0, 50).map((t) => (
              <tr key={t.id}>
                <td>
                  <span className="font-semibold">{t.title}</span> <span className="text-xs text-slate-500">{t.code}</span>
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
        <h3 className="mb-2 font-bold text-navy">Pendapatan paket per bulan</h3>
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
    <div className="rounded-2xl bg-white p-4 shadow-card">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="num mt-1 text-2xl font-extrabold text-navy">{value}</p>
    </div>
  );
}

export function AuditPanel() {
  const q = useQuery({ queryKey: ['admin', 'audit'], queryFn: () => adminAuditFn() });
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
