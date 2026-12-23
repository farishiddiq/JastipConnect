
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { CategoryEditor } from '@/components/barang/CategoryEditor';
import { SettingsPanel, TextsPanel } from '@/components/admin/Config';
import { AuditPanel, LeadsPanel, NumbersPanel, ReportsPanel, TicketsPanel, UsersPanel } from '@/components/admin/Moderation';
import { Card, Tabs } from '@/components/ui/misc';
import { useMe } from '@/hooks/useMe';

const SECTIONS = ['reports', 'users', 'tickets', 'texts', 'settings', 'leads', 'numbers', 'audit'] as const;
type Section = (typeof SECTIONS)[number];

/** The admin page (backlog 4.6, 4.13 and the kept tools). Every read and action is checked for the admin role on the server. */
export const Route = createFileRoute('/admin')({
  validateSearch: z.object({ tab: z.enum(SECTIONS).catch('reports') }),
  head: () => ({ meta: [{ title: 'Admin · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: AdminPage,
});

const LABEL: Record<Section, string> = {
  reports: 'Laporan',
  users: 'Pengguna',
  tickets: 'Tiket',
  texts: 'Teks',
  settings: 'Pengaturan',
  leads: 'Kerja sama',
  numbers: 'Angka',
  audit: 'Log',
};

function AdminPage() {
  const { user, loading } = useMe();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  if (loading) return <div className="container py-12" />;
  if (user?.role !== 'admin')
    return (
      <div className="container max-w-md py-12">
        <Card className="p-6 text-slate-600">Halaman ini hanya untuk admin.</Card>
      </div>
    );
  return (
    <div className="container py-6 sm:py-10">
      <h1 className="text-[2rem] font-bold leading-tight text-navy max-md:text-[1.75rem] max-md:leading-9">Admin</h1>
      <Tabs
        label="Bagian admin"
        value={tab}
        onChange={(v) => navigate({ search: { tab: v }, replace: true })}
        items={SECTIONS.map((s) => ({ value: s, label: LABEL[s] }))}
        className="mt-6 max-md:[&>button]:font-normal max-md:[&>button[aria-selected=true]]:font-bold"
      />
      <div className="mt-6">
        {tab === 'reports' && <ReportsPanel />}
        {tab === 'users' && <UsersPanel />}
        {tab === 'tickets' && <TicketsPanel />}
        {tab === 'texts' && <TextsPanel />}
        {tab === 'settings' && <SettingsPanel categoryEditor={<CategoryEditor />} />}
        {tab === 'leads' && <LeadsPanel />}
        {tab === 'numbers' && <NumbersPanel />}
        {tab === 'audit' && <AuditPanel />}
      </div>
    </div>
  );
}



