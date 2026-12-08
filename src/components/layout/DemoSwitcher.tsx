import * as React from 'react';
import { Link, useRouter } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { demoSignInFn, listDemoAccountsFn, resetDemoFn } from '@/backend/demo/functions';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useRefreshAll } from '@/hooks/useMe';

/** Test site only (DEMO_MODE): switch to a seeded account, reset the data, read the outbox. */
export function DemoSwitcher() {
  const [open, setOpen] = React.useState(false);
  const accounts = useQuery({ queryKey: ['demo-accounts'], queryFn: () => listDemoAccountsFn(), enabled: open });
  const refresh = useRefreshAll();
  const router = useRouter();

  async function become(userId: string) {
    await demoSignInFn({ data: { userId } });
    await refresh();
    setOpen(false);
    router.navigate({ to: '/' });
  }
  async function reset() {
    if (!window.confirm('Hapus semua data dan isi ulang data demo?')) return;
    await resetDemoFn();
    await refresh();
    setOpen(false);
    router.navigate({ to: '/' });
  }

  return (
    <>
      <button type="button" className="font-semibold text-teal-700 underline" onClick={() => setOpen(true)}>
        Akun demo
      </button>
      <Link to="/dev/outbox">Kotak keluar</Link>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Akun demo (situs uji)</DialogTitle>
            <DialogDescription>Hanya ada di situs uji. Situs live tidak punya pengalih akun.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-2">
            {accounts.data?.map((a) => (
              <Button key={a.id} variant="outline" className="w-full justify-between" onClick={() => become(a.id)}>
                <span>{a.name}</span>
                <span className="text-xs text-slate-500">{a.role === 'admin' ? 'Admin' : a.provider ? 'Penyedia' : 'Klien'}</span>
              </Button>
            ))}
            <Button variant="ghost" className="w-full text-red-600" onClick={reset}>
              Reset data demo
            </Button>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}
