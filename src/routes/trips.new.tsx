import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { createTripFn } from '@/backend/trips/functions';
import { PageHeader } from '@/components/listing/display';
import { SignedIn } from '@/components/listing/SignedIn';
import { PublishProblemNote, usePublish } from '@/components/trips/publish';
import { TripForm, type TripFormValue } from '@/components/trips/TripForm';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/misc';
import { errorMessage, unwrap } from '@/lib/errors';

/** Post a trip (backlog 2.1): save a draft, then publish (Bagasi) or add items first (Barang, workstream B). */
export const Route = createFileRoute('/trips/new')({
  head: () => ({ meta: [{ title: 'Pasang trip · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk memasang trip.">
      <NewTrip />
    </SignedIn>
  ),
});

function NewTrip() {
  const qc = useQueryClient();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<{ id: string; code: string; kind: TripFormValue['kind'] } | null>(null);

  async function submit(v: TripFormValue) {
    setBusy(true);
    setError(null);
    try {
      const r = unwrap(await createTripFn({ data: v }));
      await qc.invalidateQueries({ queryKey: ['trips'] });
      setSaved({ id: r.id, code: r.code, kind: v.kind });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container max-w-2xl py-6 sm:py-8">
      <PageHeader title="Pasang trip" description={<><span className="max-md:hidden">Gratis. Simpan sebagai draf dulu, lalu terbitkan.</span>
<span className="md:hidden">Gratis. Bisa disimpan sebagai draf.</span></>} />
      {saved ? <Saved trip={saved} /> : <TripForm busy={busy} error={error} onSubmit={submit} />}
    </div>
  );
}

function Saved({ trip }: { trip: { id: string; code: string; kind: 'bagasi' | 'barang' } }) {
  const { publish, busy, problem } = usePublish();
  const [published, setPublished] = React.useState(false);
  return (
    <Card className="p-6 text-center">
      <CheckCircle2 className="mx-auto h-10 w-10 text-teal-600" aria-hidden />
      <h2 className="mt-2 text-xl font-bold text-navy">{published ? 'Trip sudah buka' : 'Draf tersimpan'}</h2>
      <p className="mt-1 text-sm text-slate-600">
        {published
          ? 'Bagikan linknya ke grup WhatsApp. Request masuk ke lembar order.'
          : trip.kind === 'barang'
            ? 'Langkah berikutnya: tambahkan barang yang bisa Anda belikan.'
            : 'Terbitkan supaya klien bisa mengirim request.'}
      </p>
      <div className="mt-5 grid gap-2 sm:mx-auto sm:max-w-xs">
        {published ? (
          <Button asChild size="lg">
            <Link to="/t/$code" params={{ code: trip.code }}>
              Lihat dan bagikan trip
            </Link>
          </Button>
        ) : trip.kind === 'barang' ? (
          <Button asChild size="lg">
            <Link to="/trips/$id/items" params={{ id: trip.id }}>Tambah barang</Link>
          </Button>
        ) : (
          <Button size="lg" disabled={busy} onClick={async () => setPublished(await publish(trip.id))}>
            {busy ? 'Menerbitkan…' : 'Terbitkan sekarang'}
          </Button>
        )}
        <Button asChild variant="ghost">
          <Link to="/trips">Ke Trip saya</Link>
        </Button>
      </div>
      <PublishProblemNote problem={problem} />
    </Card>
  );
}
