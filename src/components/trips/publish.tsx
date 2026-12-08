import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { publishTripFn } from '@/backend/trips/functions';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/errors';

export type PublishProblem = { message: string; code: string };

/**
 * Publishes a trip (backlog 2.1). The server refuses when the provider profile is incomplete (1.4, 1.6) or the free
 * limit is reached (4.9); its message is the editable free-limit text, shown as is.
 */
export function usePublish() {
  const qc = useQueryClient();
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<PublishProblem | null>(null);
  const publish = async (tripId: string) => {
    setBusy(true);
    setProblem(null);
    try {
      const r = await publishTripFn({ data: { tripId } });
      if (!r.ok) {
        setProblem({ message: r.error, code: r.code });
        return false;
      }
      toast.success('Trip diterbitkan', { description: 'Trip sekarang buka untuk request. Bagikan linknya.' });
      await qc.invalidateQueries({ queryKey: ['trips'] });
      return true;
    } catch (e) {
      setProblem({ message: errorMessage(e), code: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { publish, busy, problem };
}

export function PublishProblemNote({ problem }: { problem: PublishProblem | null }) {
  if (!problem) return null;
  return (
    <div role="alert" className="mt-3 rounded-2xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
      <p className="font-semibold">{problem.message}</p>
      {problem.code === 'provider_incomplete' && (
        <Button asChild size="sm" className="mt-2">
          <Link to="/become-provider">Lengkapi profil penyedia</Link>
        </Button>
      )}
    </div>
  );
}
