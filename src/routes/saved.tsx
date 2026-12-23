import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { mySavedFn } from '@/backend/profile/functions';
import { EmptyState, PageHeader } from '@/components/listing/display';
import { SignedIn } from '@/components/listing/SignedIn';
import { TripGrid } from '@/components/listing/TripCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';

/** Saved listings (kept from the demo), on the same cards as Jelajahi. A trip that stopped taking orders says so. */
export const Route = createFileRoute('/saved')({
  head: () => ({ meta: [{ title: 'Tersimpan · JastipConnect' }] }),
  component: () => (
    <SignedIn reason="Masuk untuk melihat listing yang Anda simpan.">
      <SavedPage />
    </SignedIn>
  ),
});

function SavedPage() {
  const saved = useQuery({ queryKey: ['saved'], queryFn: () => mySavedFn() });
  return (
    <div className="container py-6 sm:py-8">
      <PageHeader title="Tersimpan" />
      {saved.isLoading ? (
        <Skeleton className="h-72" />
      ) : saved.data?.length ? (
        <section aria-labelledby="saved-title">
          <h2 id="saved-title" className="mb-3 text-sm font-normal text-slate-500">
            {saved.data.length} trip
          </h2>
          <TripGrid savable trips={saved.data.map((r) => r.trip)} providers={saved.data.map((r) => r.provider)} />
        </section>
      ) : (
        <EmptyState
          icon={<Heart />}
          title="Belum ada listing tersimpan"
          description="Ketuk ikon hati di listing untuk menyimpannya di sini."
          action={
            <Button asChild>
              <Link to="/explore">Jelajahi trip</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
