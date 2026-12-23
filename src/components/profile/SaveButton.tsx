import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';
import { savedIdsFn, toggleSavedFn } from '@/backend/profile/functions';
import { useSignIn } from '@/components/auth/SignIn';
import { useMe } from '@/hooks/useMe';
import { errorMessage, unwrap } from '@/lib/errors';
import { cn } from '@/lib/utils';

export const SAVED_IDS_KEY = ['saved-ids'] as const;

/** Heart button for a listing (kept: saved listings, /saved). Signed-out users are asked to sign in. */
export function SaveButton({ tripId, className }: { tripId: string; className?: string }) {
  const { user, loading } = useMe();
  const signIn = useSignIn();
  const qc = useQueryClient();
  const ids = useQuery({ queryKey: SAVED_IDS_KEY, queryFn: () => savedIdsFn(), enabled: !!user });
  const saved = !!ids.data?.includes(tripId);
  const toggle = useMutation({
    mutationFn: async () => unwrap(await toggleSavedFn({ data: { tripId } })),
    onSuccess: (r) => {
      qc.setQueryData<string[]>(SAVED_IDS_KEY, (old = []) => (r.saved ? [...old, tripId] : old.filter((x) => x !== tripId)));
      void qc.invalidateQueries({ queryKey: ['saved'] });
      toast.success(r.saved ? 'Disimpan' : 'Dihapus dari simpanan');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        // Not in `disabled`: the server and the browser would render it differently.
        if (loading || ids.isLoading) return;
        if (!user) return signIn({ reason: 'Masuk untuk menyimpan listing.' });
        toggle.mutate();
      }}
      disabled={toggle.isPending}
      aria-pressed={saved}
      aria-label={saved ? 'Hapus dari simpanan' : 'Simpan listing'}
      className={cn(
        'flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-navy shadow-sm transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500',
        className,
      )}
    >
      <Heart className={cn('h-5 w-5', saved && 'fill-red-500 text-red-500')} />
    </button>
  );
}
