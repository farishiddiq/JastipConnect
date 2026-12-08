import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import { toast } from 'sonner';
import { myTripsFn, updateTripFn } from '@/backend/trips/functions';
import { EmptyState, PageHeader } from '@/components/listing/display';
import { SignedIn } from '@/components/listing/SignedIn';
import { TripForm, type TripFormValue } from '@/components/trips/TripForm';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { errorMessage, unwrap } from '@/lib/errors';

/** Edit a trip (backlog 2.1). Kind cannot change; total kg cannot drop below what is taken (checked on the server). */
export const Route = createFileRoute('/trips/$id/edit')({
  head: () => ({ meta: [{ title: 'Ubah trip · JastipConnect' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk mengubah trip.">
      <EditTrip />
    </SignedIn>
  ),
});

function EditTrip() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const mine = useQuery({ queryKey: ['trips', 'mine'], queryFn: () => myTripsFn() });
  const trip = mine.data?.find((t) => t.id === id);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(v: TripFormValue) {
    setBusy(true);
    setError(null);
    try {
      unwrap(await updateTripFn({ data: { tripId: id, trip: v } }));
      await qc.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Perubahan tersimpan');
      navigate({ to: '/trips' });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container max-w-2xl py-6 sm:py-8">
      <PageHeader title="Ubah trip" description={trip?.title} />
      {mine.isLoading ? (
        <Skeleton className="h-96" />
      ) : !trip ? (
        <EmptyState
          icon={<Package />}
          title="Trip tidak ditemukan"
          action={
            <Button asChild>
              <Link to="/trips">Ke Trip saya</Link>
            </Button>
          }
        />
      ) : (
        <TripForm trip={trip} busy={busy} error={error} onSubmit={submit} />
      )}
    </div>
  );
}
